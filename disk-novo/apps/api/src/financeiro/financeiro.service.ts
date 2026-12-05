import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { calcularBordero, formatarDinheiro, valorIngressoProdutor, type PermissaoEvento, type TipoFormaPagamento } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { contexto } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';
import { CancelarRepasseDto, ConfigBorderoDto, DespesaDto, EventosFinanceiroDto, ReabrirDto, RepasseDto } from './financeiro.dto';

const CONFIG_PADRAO = { issPercentual: 0, taxaCredito: 0, taxaDebito: 0, taxaPix: 0, observacoes: null as string | null };
const CANCELADOS = ['CANCELADO_CLIENTE', 'CANCELADO_EMPRESA', 'ESTORNADO'] as const;

type Acesso = { produtor: boolean; verDespesas: boolean };

/**
 * Financeiro do evento: borderô (calculado na hora a partir das vendas), despesas, fechamento
 * (congela o borderô e trava despesas) e repasses ao produtor. A fórmula fica em @disk/shared (calcularBordero).
 */
@Injectable()
export class FinanceiroService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Eventos com o resumo financeiro (líquido, repasse, quanto já foi pago). Produtor: só os com a flag borderô. */
  async eventos(f: EventosFinanceiroDto) {
    const u = contexto.atual().usuario!;
    const where: Prisma.EventoWhereInput = {
      ...(f.busca?.trim() ? { nome: { contains: f.busca.trim(), mode: 'insensitive' } } : {}),
      ...(u.tipoUsuario === 'PRODUTOR' ? { responsaveis: { some: { usuarioId: u.id, permissoes: { has: 'bordero' } } } } : {}),
      ...(f.situacao === 'FECHADO' ? { fechamentos: { some: { status: 'ATIVO' } } } : {}),
      ...(f.situacao === 'ABERTO' ? { fechamentos: { none: { status: 'ATIVO' } } } : {}),
    };
    const [total, eventos] = await Promise.all([
      this.prisma.evento.count({ where }),
      this.prisma.evento.findMany({
        where,
        orderBy: [{ dataShow: 'desc' }, { id: 'desc' }],
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
        select: { id: true, nome: true, dataShow: true, status: true, local: { select: { nome: true, cidade: true, uf: true } } },
      }),
    ]);
    const itens = await Promise.all(
      eventos.map(async (e) => {
        const [calc, fechamento, pago] = await Promise.all([
          this.calcular(e.id),
          this.fechamentoAtivo(e.id),
          this.totalRepassado(e.id),
        ]);
        const repasse = fechamento?.repasse ?? calc.totais.repasse;
        return {
          ...e,
          quantidade: calc.totais.quantidade,
          liquidoIngressos: calc.totais.liquidoIngressos,
          repasse,
          repassado: pago,
          saldo: repasse - pago,
          fechadoEm: fechamento?.fechadoEm ?? null,
        };
      }),
    );
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  /** Borderô do evento. Fechado: os números congelados no fechamento, e se as vendas mudaram depois. */
  async bordero(eventoId: number) {
    const acesso = await this.acesso(eventoId, 'bordero');
    const evento = await this.prisma.evento.findUniqueOrThrow({
      where: { id: eventoId },
      select: {
        id: true,
        nome: true,
        dataShow: true,
        status: true,
        avisoBordero: true,
        local: { select: { nome: true, cidade: true, uf: true } },
        produtores: { select: { principal: true, produtor: { select: { id: true, nomeFantasia: true, razaoSocial: true, documento: true } } } },
      },
    });
    const [atual, fechamento, config, repasses] = await Promise.all([
      this.calcular(eventoId),
      this.prisma.fechamentoFinanceiro.findFirst({
        where: { eventoId, status: 'ATIVO' },
        include: { fechadoPor: { select: { nome: true } } },
      }),
      this.config(eventoId),
      this.repassesAtivos(eventoId),
    ]);
    const bordero = fechamento ? (fechamento.dados as unknown as typeof atual) : atual;
    const repassado = repasses.reduce((s, r) => s + r.valor, 0);
    return {
      evento: { ...evento, produtores: evento.produtores.map((p) => ({ ...p.produtor, principal: p.principal })) },
      config: fechamento ? bordero.config : config,
      fechamento: fechamento
        ? {
            id: fechamento.id,
            fechadoEm: fechamento.fechadoEm,
            fechadoPor: fechamento.fechadoPor.nome,
            /** As vendas ou despesas mudaram depois do fechamento (ex.: um cancelamento): reabra e feche de novo. */
            divergente: atual.totais.repasse !== fechamento.repasse || atual.totais.quantidade !== bordero.totais.quantidade,
            repasseAtual: atual.totais.repasse,
          }
        : null,
      ...this.paraQuemVe(bordero, acesso),
      repassado,
      saldo: bordero.totais.repasse - repassado,
      podeVerDespesas: acesso.verDespesas,
    };
  }

  async salvarConfig(eventoId: number, dto: ConfigBorderoDto) {
    await this.exigirInterno();
    return this.prisma.$transaction(async (tx) => {
      await this.travarAberto(tx, eventoId);
      const antes = await tx.borderoConfig.findUnique({ where: { eventoId } });
      const dados = { ...dto, observacoes: dto.observacoes?.trim() || null };
      const c = await tx.borderoConfig.upsert({ where: { eventoId }, create: { eventoId, ...dados }, update: dados });
      await this.auditoria.registrar({ acao: 'CONFIGURAR_BORDERO', entidade: 'Evento', entidadeId: eventoId, antes: antes ?? CONFIG_PADRAO, depois: dados, tx });
      return c;
    });
  }

  // ---------- despesas ----------

  async despesas(eventoId: number) {
    const acesso = await this.acesso(eventoId, 'bordero');
    if (!acesso.verDespesas) throw new ForbiddenException('Sem permissão para ver as despesas deste evento');
    return this.prisma.despesa.findMany({
      where: { eventoId, excluidaEm: null },
      orderBy: [{ data: 'asc' }, { id: 'asc' }],
      include: { criadoPor: { select: { nome: true } } },
    });
  }

  async criarDespesa(eventoId: number, dto: DespesaDto) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    return this.prisma.$transaction(async (tx) => {
      await this.travarAberto(tx, eventoId);
      const d = await tx.despesa.create({ data: { eventoId, ...this.dadosDespesa(dto), criadoPorId: u.id } });
      await this.auditoria.registrar({ acao: 'CRIAR', entidade: 'Despesa', entidadeId: d.id, depois: { eventoId, ...this.dadosDespesa(dto) }, tx });
      return d;
    });
  }

  async editarDespesa(id: number, dto: DespesaDto) {
    await this.exigirInterno();
    return this.prisma.$transaction(async (tx) => {
      const antes = await this.despesaOuErro(tx, id);
      await this.travarAberto(tx, antes.eventoId);
      const d = await tx.despesa.update({ where: { id }, data: this.dadosDespesa(dto) });
      await this.auditoria.registrar({ acao: 'EDITAR', entidade: 'Despesa', entidadeId: id, antes, depois: this.dadosDespesa(dto), tx });
      return d;
    });
  }

  /** Não apaga: marca como excluída (some do borderô e da lista, o registro fica). */
  async excluirDespesa(id: number) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      const antes = await this.despesaOuErro(tx, id);
      await this.travarAberto(tx, antes.eventoId);
      await tx.despesa.update({ where: { id }, data: { excluidaEm: new Date(), excluidaPorId: u.id } });
      await this.auditoria.registrar({ acao: 'EXCLUIR', entidade: 'Despesa', entidadeId: id, antes, tx });
    });
    return { ok: true };
  }

  // ---------- fechamento ----------

  /** Fecha o borderô: exige que nada esteja pendente (reserva do site esperando pagamento, lote de promotor sem acerto). */
  async fechar(eventoId: number) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    return this.prisma.$transaction(async (tx) => {
      await this.travarAberto(tx, eventoId);
      const pendentes = await tx.pedido.groupBy({
        by: ['tipo'],
        where: { eventoId, status: 'AGUARDANDO_PAGAMENTO' },
        _count: { _all: true },
      });
      const promotor = pendentes.find((p) => p.tipo === 'PROMOTOR')?._count._all ?? 0;
      const reservas = pendentes.filter((p) => p.tipo !== 'PROMOTOR').reduce((s, p) => s + p._count._all, 0);
      if (promotor) throw new BadRequestException(`Há ${promotor} lote(s) de tickets de promotor sem acerto: receba ou devolva antes de fechar`);
      if (reservas) throw new BadRequestException(`Há ${reservas} pedido(s) aguardando pagamento: espere confirmar ou expirar antes de fechar`);
      const calc = await this.calcular(eventoId, tx);
      const t = calc.totais;
      const f = await tx.fechamentoFinanceiro.create({
        data: {
          eventoId,
          dados: calc as unknown as Prisma.InputJsonValue,
          liquidoIngressos: t.liquidoIngressos,
          comissao: t.comissao,
          impostos: t.impostos,
          custosPagamento: t.custosPagamento,
          despesas: t.despesas,
          repasse: t.repasse,
          fechadoPorId: u.id,
        },
      });
      await this.auditoria.registrar({
        acao: 'FECHAR_BORDERO',
        entidade: 'Evento',
        entidadeId: eventoId,
        depois: { fechamento: f.id, ingressos: t.quantidade, liquido: formatarDinheiro(t.liquidoIngressos), repasse: formatarDinheiro(t.repasse) },
        tx,
      });
      return { id: f.id };
    });
  }

  async reabrir(eventoId: number, dto: ReabrirDto) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      await this.travar(tx, eventoId);
      const f = await tx.fechamentoFinanceiro.findFirst({ where: { eventoId, status: 'ATIVO' } });
      if (!f) throw new BadRequestException('O borderô deste evento não está fechado');
      await tx.fechamentoFinanceiro.update({
        where: { id: f.id },
        data: { status: 'REABERTO', reabertoPorId: u.id, reabertoEm: new Date(), motivoReabertura: dto.motivo.trim() },
      });
      await this.auditoria.registrar({
        acao: 'REABRIR_BORDERO',
        entidade: 'Evento',
        entidadeId: eventoId,
        antes: { fechamento: f.id, repasse: formatarDinheiro(f.repasse) },
        depois: { motivo: dto.motivo.trim() },
        tx,
      });
    });
    return { ok: true };
  }

  /** Fechamentos anteriores (reabertos) e o ativo, do mais novo para o mais antigo. */
  async historico(eventoId: number) {
    await this.acesso(eventoId, 'bordero');
    return this.prisma.fechamentoFinanceiro.findMany({
      where: { eventoId },
      orderBy: { id: 'desc' },
      select: {
        id: true,
        status: true,
        repasse: true,
        fechadoEm: true,
        fechadoPor: { select: { nome: true } },
        reabertoEm: true,
        reabertoPor: { select: { nome: true } },
        motivoReabertura: true,
      },
    });
  }

  // ---------- repasses ----------

  async repasses(eventoId: number) {
    await this.acesso(eventoId, 'bordero');
    return this.prisma.repasse.findMany({
      where: { eventoId },
      orderBy: [{ pagoEm: 'asc' }, { id: 'asc' }],
      include: {
        produtor: { select: { id: true, nomeFantasia: true } },
        registradoPor: { select: { nome: true } },
        canceladoPor: { select: { nome: true } },
      },
    });
  }

  /** Registra um pagamento ao produtor. Com o borderô fechado, não pode passar do saldo; antes, é adiantamento. */
  async registrarRepasse(eventoId: number, dto: RepasseDto) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    return this.prisma.$transaction(async (tx) => {
      await this.travar(tx, eventoId);
      const produtores = await tx.eventoProdutor.findMany({ where: { eventoId }, select: { produtorId: true, principal: true } });
      const produtorId = dto.produtorId ?? produtores.find((p) => p.principal)?.produtorId ?? produtores[0]?.produtorId;
      if (!produtorId) throw new BadRequestException('O evento não tem produtor cadastrado');
      if (!produtores.some((p) => p.produtorId === produtorId)) throw new BadRequestException('Este produtor não é do evento');
      const fechamento = await tx.fechamentoFinanceiro.findFirst({ where: { eventoId, status: 'ATIVO' }, select: { repasse: true } });
      if (fechamento) {
        const saldo = fechamento.repasse - (await this.totalRepassado(eventoId, tx));
        if (dto.valor > saldo) {
          throw new BadRequestException(saldo > 0 ? `O valor passa do saldo a repassar (${formatarDinheiro(saldo)})` : 'Não há saldo a repassar');
        }
      }
      const dados = {
        eventoId,
        produtorId,
        valor: dto.valor,
        forma: dto.forma,
        pagoEm: new Date(dto.pagoEm.slice(0, 10)),
        comprovante: dto.comprovante?.trim() || null,
        observacao: dto.observacao?.trim() || null,
      };
      const r = await tx.repasse.create({ data: { ...dados, registradoPorId: u.id } });
      await this.auditoria.registrar({
        acao: fechamento ? 'REGISTRAR_REPASSE' : 'REGISTRAR_ADIANTAMENTO',
        entidade: 'Repasse',
        entidadeId: r.id,
        depois: { ...dados, valor: formatarDinheiro(dto.valor) },
        tx,
      });
      return r;
    });
  }

  async cancelarRepasse(id: number, dto: CancelarRepasseDto) {
    await this.exigirInterno();
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      const base = await tx.repasse.findUnique({ where: { id }, select: { eventoId: true } });
      if (!base) throw new NotFoundException('Repasse não encontrado');
      await this.travar(tx, base.eventoId);
      const r = await tx.repasse.findUniqueOrThrow({ where: { id } });
      if (r.canceladoEm) throw new BadRequestException('Este repasse já está cancelado');
      await tx.repasse.update({ where: { id }, data: { canceladoEm: new Date(), canceladoPorId: u.id, motivoCancelamento: dto.motivo.trim() } });
      await this.auditoria.registrar({
        acao: 'CANCELAR_REPASSE',
        entidade: 'Repasse',
        entidadeId: id,
        antes: { valor: formatarDinheiro(r.valor) },
        depois: { motivo: dto.motivo.trim() },
        tx,
      });
    });
    return { ok: true };
  }

  // ---------- cálculo ----------

  /**
   * Monta o borderô a partir das vendas efetivas: pedidos PAGOS de venda (balcão e site) e lotes de promotor
   * acertados. Cortesias, lotes de promotor em aberto e cancelados aparecem à parte, sem entrar na conta.
   */
  async calcular(eventoId: number, db: Prisma.TransactionClient = this.prisma) {
    const efetivos: Prisma.PedidoWhereInput = { eventoId, status: 'PAGO', tipo: { in: ['VENDA', 'PROMOTOR'] } };
    const [config, itens, pagamentos, descontos, despesas, cortesias, promotorAberto, cancelados, areas] = await Promise.all([
      this.config(eventoId, db),
      db.pedidoItem.findMany({
        where: { pedido: efetivos },
        select: {
          quantidade: true,
          valorUnitario: true,
          taxaUnitaria: true,
          comissaoUnitaria: true,
          taxaPorDentro: true,
          area: { select: { id: true, nome: true, ordem: true } },
          modalidade: { select: { id: true, nome: true, ordem: true } },
          pedido: { select: { tipo: true, pontoVenda: { select: { id: true, nome: true } } } },
        },
      }),
      db.pagamento.findMany({
        where: { status: 'PAGO', pedido: efetivos },
        select: { valor: true, formaPagamento: { select: { id: true, nome: true, tipo: true } } },
      }),
      db.pedido.aggregate({ where: efetivos, _sum: { desconto: true } }),
      db.despesa.findMany({ where: { eventoId, excluidaEm: null }, orderBy: [{ data: 'asc' }, { id: 'asc' }], select: { descricao: true, categoria: true, valor: true, data: true } }),
      db.pedidoItem.groupBy({ by: ['areaId'], where: { pedido: { eventoId, status: 'PAGO', tipo: 'CORTESIA' } }, _sum: { quantidade: true } }),
      db.pedido.aggregate({ where: { eventoId, status: 'AGUARDANDO_PAGAMENTO', tipo: 'PROMOTOR' }, _count: { _all: true }, _sum: { quantidade: true, total: true } }),
      db.pedido.aggregate({ where: { eventoId, status: { in: [...CANCELADOS] }, tipo: 'VENDA' }, _count: { _all: true }, _sum: { quantidade: true, total: true } }),
      db.area.findMany({ where: { eventoId, filhas: { none: {} } }, select: { id: true, nome: true, quantidadeInicial: true } }),
    ]);

    // Por área e modalidade (e preço, que pode mudar durante as vendas).
    const linhas = new Map<string, { area: string; ordemArea: number; modalidade: string; ordemMod: number; valorUnitario: number; quantidade: number; total: number }>();
    const pontos = new Map<number, { pontoVenda: string; quantidade: number; ingressos: number; taxas: number }>();
    let promotorQtd = 0;
    let promotorValor = 0;
    for (const i of itens) {
      const v = valorIngressoProdutor(i);
      const k = `${i.area.id}:${i.modalidade.id}:${v}`;
      const l = linhas.get(k) ?? { area: i.area.nome, ordemArea: i.area.ordem, modalidade: i.modalidade.nome, ordemMod: i.modalidade.ordem, valorUnitario: v, quantidade: 0, total: 0 };
      l.quantidade += i.quantidade;
      l.total += v * i.quantidade;
      linhas.set(k, l);
      const pv = i.pedido.pontoVenda;
      const p = pontos.get(pv.id) ?? { pontoVenda: pv.nome, quantidade: 0, ingressos: 0, taxas: 0 };
      p.quantidade += i.quantidade;
      p.ingressos += v * i.quantidade;
      p.taxas += i.taxaUnitaria * i.quantidade;
      pontos.set(pv.id, p);
      if (i.pedido.tipo === 'PROMOTOR') {
        promotorQtd += i.quantidade;
        promotorValor += v * i.quantidade;
      }
    }
    const formas = new Map<number, { forma: string; tipo: TipoFormaPagamento; pagamentos: number; valor: number }>();
    for (const p of pagamentos) {
      const f = formas.get(p.formaPagamento.id) ?? { forma: p.formaPagamento.nome, tipo: p.formaPagamento.tipo, pagamentos: 0, valor: 0 };
      f.pagamentos += 1;
      f.valor += p.valor;
      formas.set(p.formaPagamento.id, f);
    }

    const totalDespesas = despesas.reduce((s, d) => s + d.valor, 0);
    const totais = calcularBordero({
      itens,
      pagamentos: pagamentos.map((p) => ({ tipo: p.formaPagamento.tipo, valor: p.valor })),
      descontos: descontos._sum.desconto ?? 0,
      despesas: totalDespesas,
      config,
    });
    const qtdCortesias = cortesias.reduce((s, c) => s + (c._sum.quantidade ?? 0), 0);
    return {
      geradoEm: new Date().toISOString(),
      config,
      totais,
      porArea: [...linhas.values()]
        .sort((a, b) => a.ordemArea - b.ordemArea || a.area.localeCompare(b.area) || a.ordemMod - b.ordemMod || b.valorUnitario - a.valorUnitario)
        .map(({ ordemArea: _a, ordemMod: _m, ...l }) => l),
      porPontoVenda: [...pontos.values()].sort((a, b) => b.ingressos - a.ingressos),
      porFormaPagamento: [...formas.values()].sort((a, b) => b.valor - a.valor),
      recebido: pagamentos.reduce((s, p) => s + p.valor, 0),
      promotorAcertado: { quantidade: promotorQtd, valor: promotorValor },
      cortesias: {
        quantidade: qtdCortesias,
        porArea: cortesias
          .map((c) => ({ area: areas.find((a) => a.id === c.areaId)?.nome ?? `#${c.areaId}`, quantidade: c._sum.quantidade ?? 0 }))
          .sort((a, b) => a.area.localeCompare(b.area)),
      },
      promotorEmAberto: { lotes: promotorAberto._count._all, quantidade: promotorAberto._sum.quantidade ?? 0, valor: promotorAberto._sum.total ?? 0 },
      cancelados: { pedidos: cancelados._count._all, quantidade: cancelados._sum.quantidade ?? 0, valor: cancelados._sum.total ?? 0 },
      lotacao: { capacidade: areas.reduce((s, a) => s + a.quantidadeInicial, 0), ocupados: totais.quantidade + qtdCortesias },
      despesas: despesas.map((d) => ({ ...d, data: d.data.toISOString().slice(0, 10) })),
    };
  }

  // ---------- apoio ----------

  /** Produtor sem a flag "ver despesas": só o total, sem a lista. */
  private paraQuemVe<T extends { despesas: unknown[] }>(b: T, acesso: Acesso) {
    return { bordero: acesso.verDespesas ? b : { ...b, despesas: [] } };
  }

  private async config(eventoId: number, db: Prisma.TransactionClient = this.prisma) {
    const c = await db.borderoConfig.findUnique({ where: { eventoId } });
    return c ? { issPercentual: c.issPercentual, taxaCredito: c.taxaCredito, taxaDebito: c.taxaDebito, taxaPix: c.taxaPix, observacoes: c.observacoes } : CONFIG_PADRAO;
  }

  private fechamentoAtivo(eventoId: number) {
    return this.prisma.fechamentoFinanceiro.findFirst({ where: { eventoId, status: 'ATIVO' }, select: { repasse: true, fechadoEm: true } });
  }

  private repassesAtivos(eventoId: number) {
    return this.prisma.repasse.findMany({ where: { eventoId, canceladoEm: null }, select: { valor: true } });
  }

  private async totalRepassado(eventoId: number, db: Prisma.TransactionClient = this.prisma) {
    const r = await db.repasse.aggregate({ where: { eventoId, canceladoEm: null }, _sum: { valor: true } });
    return r._sum.valor ?? 0;
  }

  private dadosDespesa(dto: DespesaDto) {
    return {
      descricao: dto.descricao.trim(),
      categoria: dto.categoria.trim(),
      valor: dto.valor,
      data: new Date(dto.data.slice(0, 10)),
      observacao: dto.observacao?.trim() || null,
    };
  }

  private async despesaOuErro(tx: Prisma.TransactionClient, id: number) {
    const d = await tx.despesa.findUnique({ where: { id } });
    if (!d || d.excluidaEm) throw new NotFoundException('Despesa não encontrada');
    return d;
  }

  /** Mesma ordem de trava das vendas: o evento primeiro. */
  private async travar(tx: Prisma.TransactionClient, eventoId: number) {
    const r = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM "Evento" WHERE id = ${eventoId} FOR UPDATE`;
    if (!r.length) throw new NotFoundException('Evento não encontrado');
  }

  /** Trava o evento e confere que o borderô está aberto (despesas e configuração só mudam assim). */
  private async travarAberto(tx: Prisma.TransactionClient, eventoId: number) {
    await this.travar(tx, eventoId);
    const f = await tx.fechamentoFinanceiro.findFirst({ where: { eventoId, status: 'ATIVO' }, select: { id: true } });
    if (f) throw new BadRequestException('O borderô deste evento está fechado: reabra para alterar');
  }

  /** Lançamentos financeiros são só da equipe interna (o perfil Produtor não tem financeiro.editar, mas por garantia). */
  private async exigirInterno() {
    if (contexto.atual().usuario!.tipoUsuario === 'PRODUTOR') throw new ForbiddenException('Só a equipe interna faz lançamentos financeiros');
  }

  /** Interno: o perfil basta (o controller confere). Produtor: responsável no evento com a flag. */
  private async acesso(eventoId: number, flag: PermissaoEvento): Promise<Acesso> {
    const u = contexto.atual().usuario!;
    if (u.tipoUsuario !== 'PRODUTOR') {
      const e = await this.prisma.evento.findUnique({ where: { id: eventoId }, select: { id: true } });
      if (!e) throw new NotFoundException('Evento não encontrado');
      return { produtor: false, verDespesas: true };
    }
    const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId, usuarioId: u.id } } });
    if (!r) throw new NotFoundException('Evento não encontrado');
    if (!r.permissoes.includes(flag)) throw new ForbiddenException('Sem permissão neste evento para ver o borderô');
    return { produtor: true, verDespesas: r.permissoes.includes('ver-despesas') };
  }
}
