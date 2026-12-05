import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatarDinheiro, type PermissaoEvento } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { contexto } from '../common/contexto';
import { EstruturaService } from '../estrutura/estrutura.service';
import { PrismaService } from '../prisma/prisma.service';
import { gerarCodigo } from '../vendas/codigos';
import { VendasService } from '../vendas/vendas.service';
import { CancelarCortesiaDto, CortesiaDto, DevolverDto, LotesDto, PromotorDto, ReceberDto } from './ingressos.dto';

type TipoTicket = 'CORTESIA' | 'PROMOTOR';

/** Flag por evento que o produtor precisa para cada ação do menu Ticket. */
const FLAG: Record<'cortesia' | 'emitirPromotor' | 'receberPromotor' | 'devolverPromotor', PermissaoEvento> = {
  cortesia: 'imprimir-cortesias',
  emitirPromotor: 'imprimir-tickets-promotor',
  receberPromotor: 'receber-tickets-promotor',
  devolverPromotor: 'cancelar-tickets-promotor',
};
const FLAGS_LISTA: Record<TipoTicket, PermissaoEvento[]> = {
  CORTESIA: ['imprimir-cortesias'],
  PROMOTOR: ['imprimir-tickets-promotor', 'receber-tickets-promotor', 'cancelar-tickets-promotor'],
};

/**
 * Menu Ticket: cortesias (ingressos sem valor) e tickets de promotor (consignados: o promotor leva,
 * vende por fora e depois acerta: devolve os que sobraram e paga os vendidos). Os dois baixam o estoque
 * da área como uma venda e geram ingressos com QR que valem na portaria.
 */
@Injectable()
export class TicketService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vendas: VendasService,
    private readonly estrutura: EstruturaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Eventos em que o usuário pode emitir (cortesia ou promotor): não cancelados nem encerrados. */
  async eventos(tipo: TipoTicket, busca?: string) {
    const u = contexto.atual().usuario!;
    return this.prisma.evento.findMany({
      where: {
        status: { in: ['RASCUNHO', 'PARA_VENDA', 'ESGOTADO'] },
        ...(busca?.trim() ? { nome: { contains: busca.trim(), mode: 'insensitive' as const } } : {}),
        ...(u.tipoUsuario === 'PRODUTOR'
          ? { responsaveis: { some: { usuarioId: u.id, permissoes: { has: tipo === 'CORTESIA' ? FLAG.cortesia : FLAG.emitirPromotor } } } }
          : {}),
      },
      orderBy: [{ dataShow: 'asc' }, { id: 'asc' }],
      take: 50,
      select: { id: true, nome: true, dataShow: true, status: true, local: { select: { nome: true, cidade: true, uf: true } } },
    });
  }

  /** Áreas (com o disponível), modalidades com preço e pontos de venda do evento, para o formulário de emissão. */
  async painel(eventoId: number, tipo: TipoTicket) {
    await this.exigirFlag(eventoId, tipo === 'CORTESIA' ? FLAG.cortesia : FLAG.emitirPromotor);
    const ev = await this.prisma.evento.findUnique({
      where: { id: eventoId },
      select: {
        id: true,
        nome: true,
        dataShow: true,
        status: true,
        local: { select: { nome: true, cidade: true, uf: true } },
        pontosVenda: { select: { pontoVenda: { select: { id: true, nome: true, tipo: true } } } },
      },
    });
    if (!ev) throw new NotFoundException('Evento não encontrado');
    const est = await this.estrutura.carregar(eventoId);
    return {
      evento: { ...ev, pontosVenda: ev.pontosVenda.map((p) => p.pontoVenda) },
      modalidades: est.modalidades.filter((m) => m.habilitada).map((m) => ({ id: m.id, nome: m.nome, tipo: m.tipo })),
      areas: est.areas
        .filter((a) => a.folha)
        .map((a) => ({
          id: a.id,
          nome: a.nome,
          cor: a.cor,
          nominal: a.nominal,
          bloqueada: this.estrutura.bloqueadaNaArvore(est, a),
          disponivel: a.quantidadeDisponivel,
          precos: a.precos.map((p) => ({ modalidadeId: p.eventoModalidadeId, valor: p.valor })),
        })),
    };
  }

  emitirCortesia(dto: CortesiaDto) {
    return this.emitir('CORTESIA', dto, dto.motivo);
  }

  emitirPromotor(dto: PromotorDto) {
    return this.emitir('PROMOTOR', dto);
  }

  /** Cortesias ou lotes de promotor, com a contagem dos ingressos por situação. */
  async lotes(f: LotesDto) {
    const u = contexto.atual().usuario!;
    const where: Prisma.PedidoWhereInput = {
      tipo: f.tipo,
      eventoId: f.eventoId,
      ...(f.busca?.trim() ? { destinatario: { contains: f.busca.trim(), mode: 'insensitive' } } : {}),
      ...(u.tipoUsuario === 'PRODUTOR' ? { evento: { responsaveis: { some: { usuarioId: u.id, permissoes: { hasSome: FLAGS_LISTA[f.tipo] } } } } } : {}),
    };
    const [lista, total] = await this.prisma.$transaction([
      this.prisma.pedido.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
        select: {
          id: true,
          codigo: true,
          status: true,
          destinatario: true,
          quantidade: true,
          total: true,
          criadoEm: true,
          evento: { select: { id: true, nome: true, dataShow: true } },
          vendedor: { select: { nome: true } },
          itens: { select: { area: { select: { nome: true } }, ingressos: { select: { status: true } } } },
        },
      }),
      this.prisma.pedido.count({ where }),
    ]);
    const itens = lista.map(({ itens: linhas, ...p }) => {
      const ingressos = linhas.flatMap((l) => l.ingressos);
      return {
        ...p,
        areas: [...new Set(linhas.map((l) => l.area.nome))].join(', '),
        ingressos: {
          emitidos: ingressos.length,
          validos: ingressos.filter((x) => x.status === 'VALIDO').length,
          utilizados: ingressos.filter((x) => x.status === 'UTILIZADO').length,
          cancelados: ingressos.filter((x) => x.status === 'CANCELADO').length,
        },
      };
    });
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  /** Cancela uma cortesia inteira (ingressos que já entraram impedem). Devolve o estoque. */
  async cancelarCortesia(id: number, dto: CancelarCortesiaDto) {
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      const p = await this.travarLote(tx, id, 'CORTESIA');
      await this.exigirFlag(p.eventoId, FLAG.cortesia);
      if (p.status !== 'PAGO') throw new BadRequestException('Esta cortesia já está cancelada');
      const ingressos = p.itens.flatMap((i) => i.ingressos);
      const usados = ingressos.filter((x) => x.status === 'UTILIZADO').length;
      if (usados) throw new BadRequestException(`${usados} ingresso(s) desta cortesia já entraram no evento; ela não pode ser cancelada`);
      await this.vendas.devolverEstoque(tx, p.itens);
      await tx.ingresso.updateMany({ where: { id: { in: ingressos.map((x) => x.id) }, status: 'VALIDO' }, data: { status: 'CANCELADO' } });
      await tx.pedido.update({
        where: { id },
        data: { status: 'CANCELADO_EMPRESA', canceladoEm: new Date(), canceladoPorId: u.id, motivoCancelamento: dto.motivo.trim() },
      });
      await this.estrutura.reabrirSeEsgotado(tx, p.eventoId);
      await this.auditoria.registrar({
        acao: 'CANCELAR_CORTESIA',
        entidade: 'Pedido',
        entidadeId: id,
        antes: { status: p.status },
        depois: { status: 'CANCELADO_EMPRESA', motivo: dto.motivo.trim() },
        tx,
      });
    });
    return this.vendas.pedido(id);
  }

  /**
   * Promotor devolveu tickets que não vendeu: eles são cancelados e a quantidade volta à área.
   * O valor a acertar passa a ser só o dos que ficaram. Devolvendo todos, o lote é cancelado.
   */
  async devolver(id: number, dto: DevolverDto) {
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      const p = await this.travarLote(tx, id, 'PROMOTOR');
      await this.exigirFlag(p.eventoId, FLAG.devolverPromotor);
      if (p.status !== 'AGUARDANDO_PAGAMENTO') throw new BadRequestException('Este lote já foi acertado ou cancelado');
      const todos = p.itens.flatMap((i) => i.ingressos.map((x) => ({ ...x, item: i })));
      const pedidos = new Set(dto.ingressos);
      const alvo = todos.filter((x) => pedidos.has(x.id));
      if (alvo.length !== pedidos.size) throw new BadRequestException('Ticket não pertence a este lote');
      const usado = alvo.find((x) => x.status === 'UTILIZADO');
      if (usado) throw new BadRequestException(`O ticket ${usado.codigo} já entrou no evento: foi vendido, não pode ser devolvido`);
      const cancelado = alvo.find((x) => x.status === 'CANCELADO');
      if (cancelado) throw new BadRequestException(`O ticket ${cancelado.codigo} já foi devolvido`);

      await tx.ingresso.updateMany({ where: { id: { in: alvo.map((x) => x.id) } }, data: { status: 'CANCELADO' } });
      const porItem = new Map<number, { areaId: number; quantidade: number; valor: number }>();
      for (const x of alvo) {
        const atual = porItem.get(x.item.id) ?? { areaId: x.item.areaId, quantidade: 0, valor: x.item.totalUnitario };
        atual.quantidade++;
        porItem.set(x.item.id, atual);
      }
      await this.vendas.devolverEstoque(tx, [...porItem.values()]);

      const restantes = todos.filter((x) => x.status !== 'CANCELADO' && !pedidos.has(x.id));
      if (restantes.length === 0) {
        // Todos voltaram: o lote é cancelado como está (as quantidades ficam como foram emitidas).
        await tx.pedido.update({
          where: { id },
          data: { status: 'CANCELADO_EMPRESA', canceladoEm: new Date(), canceladoPorId: u.id, motivoCancelamento: 'Todos os tickets devolvidos pelo promotor' },
        });
      } else {
        for (const [itemId, d] of porItem) await tx.pedidoItem.update({ where: { id: itemId }, data: { quantidade: { decrement: d.quantidade } } });
        const subtotal = restantes.reduce((s, x) => s + x.item.valorUnitario, 0);
        const total = restantes.reduce((s, x) => s + x.item.totalUnitario, 0);
        await tx.pedido.update({ where: { id }, data: { quantidade: restantes.length, subtotal, taxas: total - subtotal, total } });
      }
      await this.estrutura.reabrirSeEsgotado(tx, p.eventoId);
      await this.auditoria.registrar({
        acao: 'DEVOLVER_PROMOTOR',
        entidade: 'Pedido',
        entidadeId: id,
        antes: { quantidade: p.quantidade, total: formatarDinheiro(p.total) },
        depois: {
          devolvidos: alvo.map((x) => x.codigo).join(', '),
          quantidade: restantes.length,
          total: formatarDinheiro(restantes.reduce((s, x) => s + x.item.totalUnitario, 0)),
          status: restantes.length ? p.status : 'CANCELADO_EMPRESA',
        },
        tx,
      });
    });
    return this.vendas.pedido(id);
  }

  /**
   * Acerto do promotor: os tickets que ficaram com ele contam como vendidos e o valor deles é pago.
   * Equipe da Disk recebe no próprio caixa aberto; o produtor (com a flag) recebe direto, sem caixa.
   */
  async receber(id: number, dto: ReceberDto) {
    const u = contexto.atual().usuario!;
    await this.prisma.$transaction(async (tx) => {
      const p = await this.travarLote(tx, id, 'PROMOTOR');
      await this.exigirFlag(p.eventoId, FLAG.receberPromotor);
      if (p.status !== 'AGUARDANDO_PAGAMENTO') throw new BadRequestException('Este lote já foi acertado ou cancelado');
      const formas = await tx.eventoFormaPagamento.findMany({
        where: { eventoId: p.eventoId, formaPagamento: { ativo: true } },
        select: { formaPagamento: { select: { id: true, nome: true, tipo: true } } },
      });
      const pagamentos = this.vendas.validarPagamentos(dto, formas.map((f) => f.formaPagamento), p.total);
      const caixa = u.tipoUsuario === 'PRODUTOR' || pagamentos.length === 0 ? null : await tx.caixa.findFirst({ where: { usuarioId: u.id, status: 'ABERTO' } });
      if (u.tipoUsuario !== 'PRODUTOR' && pagamentos.length && !caixa) throw new BadRequestException('Abra o seu caixa para receber o acerto (menu Caixa)');
      const momento = new Date();
      for (const pg of pagamentos) {
        await tx.pagamento.create({ data: { ...pg, pedidoId: id, status: 'PAGO', pagoEm: momento } });
        if (caixa) {
          await tx.movimentoCaixa.create({
            data: { caixaId: caixa.id, tipo: 'VENDA', formaPagamentoId: pg.formaPagamentoId, valor: pg.valor, pedidoId: id, usuarioId: u.id, descricao: `Acerto do promotor ${p.destinatario ?? ''}`.trim() },
          });
        }
      }
      await tx.pedido.update({ where: { id }, data: { status: 'PAGO', pagoEm: momento, caixaId: caixa?.id ?? null } });
      await this.auditoria.registrar({
        acao: 'RECEBER_PROMOTOR',
        entidade: 'Pedido',
        entidadeId: id,
        antes: { status: p.status },
        depois: {
          status: 'PAGO',
          vendidos: p.quantidade,
          total: formatarDinheiro(p.total),
          pagamentos: pagamentos.map((pg) => `${formas.find((f) => f.formaPagamento.id === pg.formaPagamentoId)?.formaPagamento.nome} ${formatarDinheiro(pg.valor)}`).join(', ') || null,
          caixa: caixa ? `Caixa ${caixa.id}` : u.tipoUsuario === 'PRODUTOR' ? 'recebido pelo produtor' : null,
        },
        tx,
      });
    });
    return this.vendas.pedido(id);
  }

  /** Formas de pagamento aceitas no evento (para o acerto do promotor). */
  async formasPagamento(id: number) {
    const p = await this.prisma.pedido.findUnique({ where: { id }, select: { eventoId: true, tipo: true, vendedorId: true } });
    if (!p || p.tipo !== 'PROMOTOR') throw new NotFoundException('Lote não encontrado');
    await this.vendas.garantirAcessoPedido(p);
    const formas = await this.prisma.eventoFormaPagamento.findMany({
      where: { eventoId: p.eventoId, formaPagamento: { ativo: true } },
      select: { formaPagamento: { select: { id: true, nome: true, tipo: true } } },
      orderBy: { formaPagamento: { nome: 'asc' } },
    });
    return formas.map((f) => f.formaPagamento);
  }

  // ---------- núcleo ----------

  private async emitir(tipo: TipoTicket, dto: CortesiaDto | PromotorDto, motivo?: string) {
    const u = contexto.atual().usuario!;
    await this.exigirFlag(dto.eventoId, tipo === 'CORTESIA' ? FLAG.cortesia : FLAG.emitirPromotor);
    for (let tentativa = 1; ; tentativa++) {
      try {
        const id = await this.prisma.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${dto.eventoId} FOR UPDATE`;
            const ev = await tx.evento.findUnique({
              where: { id: dto.eventoId },
              include: { pontosVenda: { include: { pontoVenda: { select: { id: true, tipo: true } } }, orderBy: { pontoVendaId: 'asc' } } },
            });
            if (!ev) throw new NotFoundException('Evento não encontrado');
            if (ev.status === 'CANCELADO' || ev.status === 'ENCERRADO') throw new BadRequestException('Evento cancelado ou encerrado');
            const pontos = ev.pontosVenda.map((p) => p.pontoVenda);
            const ponto = dto.pontoVendaId ? pontos.find((p) => p.id === dto.pontoVendaId) : (pontos.find((p) => p.tipo !== 'ONLINE') ?? pontos[0]);
            if (!ponto) throw new BadRequestException(dto.pontoVendaId ? 'Este ponto de venda não está no evento' : 'Cadastre um ponto de venda no evento');

            const est = await this.estrutura.carregar(ev.id, tx);
            const inteira = est.modalidades.find((m) => m.tipo === 'INTEIRA' && m.habilitada) ?? est.modalidades.find((m) => m.tipo === 'INTEIRA');
            const juntos = new Map<string, { areaId: number; modalidadeId?: number; quantidade: number; titulares: { nome?: string; cpf?: string }[] }>();
            for (const i of dto.itens) {
              const modalidadeId = 'modalidadeId' in i ? (i.modalidadeId as number) : undefined;
              const k = `${i.areaId}-${modalidadeId ?? ''}`;
              const atual = juntos.get(k) ?? { areaId: i.areaId, modalidadeId, quantidade: 0, titulares: [] };
              atual.quantidade += i.quantidade;
              atual.titulares.push(...(i.titulares ?? []));
              juntos.set(k, atual);
            }
            const calculados = [...juntos.values()].map((i) => {
              const area = est.areas.find((a) => a.id === i.areaId);
              if (!area) throw new BadRequestException('Área não encontrada neste evento');
              if (!area.folha) throw new BadRequestException(`"${area.nome}" tem subáreas: escolha uma delas`);
              // Cortesia sai como Inteira com valor zero; promotor leva o preço da modalidade (sem taxa de conveniência).
              const mod = tipo === 'CORTESIA' ? inteira : est.modalidades.find((m) => m.id === i.modalidadeId);
              if (!mod) throw new BadRequestException(tipo === 'CORTESIA' ? 'O evento precisa da modalidade Inteira' : 'Modalidade não encontrada neste evento');
              let valor = 0;
              if (tipo === 'PROMOTOR') {
                const preco = area.precos.find((p) => p.eventoModalidadeId === mod.id);
                if (!preco) throw new BadRequestException(`"${area.nome}" não tem preço de ${mod.nome}`);
                valor = preco.valor;
              }
              return { ...i, area, mod, valor, titulares: this.vendas.titulares(area.nome, area.nominal, i.quantidade, i.titulares) };
            });
            const quantidade = calculados.reduce((s, i) => s + i.quantidade, 0);
            if (quantidade > 1000) throw new BadRequestException('No máximo 1000 ingressos por emissão');
            if (tipo === 'PROMOTOR') {
              const cotas = await this.vendas.cotasMeia(tx, ev.id);
              for (const i of calculados) {
                const cota = cotas.find((c) => c.modalidadeId === i.mod.id);
                const pedidas = calculados.filter((x) => x.mod.id === i.mod.id).reduce((s, x) => s + x.quantidade, 0);
                if (cota && pedidas > cota.restante) throw new BadRequestException(`Cota de ${i.mod.nome} esgotada: restam ${cota.restante} de ${cota.limite}`);
              }
            }
            await this.vendas.baixarEstoque(tx, calculados);

            const total = calculados.reduce((s, i) => s + i.valor * i.quantidade, 0);
            const pedido = await tx.pedido.create({
              data: {
                codigo: gerarCodigo(8),
                tipo,
                destinatario: dto.destinatario.trim(),
                eventoId: ev.id,
                pontoVendaId: ponto.id,
                vendedorId: u.id,
                status: tipo === 'CORTESIA' ? 'PAGO' : 'AGUARDANDO_PAGAMENTO',
                pagoEm: tipo === 'CORTESIA' ? new Date() : null,
                subtotal: total,
                taxas: 0,
                total,
                quantidade,
              },
            });
            for (const i of calculados) {
              const item = await tx.pedidoItem.create({
                data: {
                  pedidoId: pedido.id,
                  areaId: i.area.id,
                  eventoModalidadeId: i.mod.id,
                  quantidade: i.quantidade,
                  valorUnitario: i.valor,
                  taxaUnitaria: 0,
                  totalUnitario: i.valor,
                  taxaPorDentro: i.mod.taxaPorDentro,
                },
              });
              await this.vendas.emitirIngressos(tx, item.id, ev.id, i.titulares, tipo);
            }
            await this.vendas.marcarSeEsgotou(tx, ev.id);
            await this.auditoria.registrar({
              acao: tipo === 'CORTESIA' ? 'EMITIR_CORTESIA' : 'EMITIR_PROMOTOR',
              entidade: 'Pedido',
              entidadeId: pedido.id,
              depois: {
                codigo: pedido.codigo,
                evento: ev.nome,
                destinatario: dto.destinatario.trim(),
                itens: calculados.map((i) => `${i.quantidade}× ${i.area.nome}${tipo === 'PROMOTOR' ? ` · ${i.mod.nome}` : ''}`).join(', '),
                total: tipo === 'PROMOTOR' ? formatarDinheiro(total) : null,
                motivo: motivo?.trim() || null,
              },
              tx,
            });
            return pedido.id;
          },
          { timeout: 30_000, maxWait: 20_000 },
        );
        return this.vendas.pedido(id);
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && tentativa < 3) continue;
        throw e;
      }
    }
  }

  /** Trava evento e pedido (mesma ordem da venda) e devolve o lote com itens e ingressos. */
  private async travarLote(tx: Prisma.TransactionClient, id: number, tipo: TipoTicket) {
    const base = await tx.pedido.findUnique({ where: { id }, select: { eventoId: true, tipo: true } });
    if (!base || base.tipo !== tipo) throw new NotFoundException(tipo === 'CORTESIA' ? 'Cortesia não encontrada' : 'Lote não encontrado');
    await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${base.eventoId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Pedido" WHERE id = ${id} FOR UPDATE`;
    return tx.pedido.findUniqueOrThrow({ where: { id }, include: { itens: { include: { ingressos: { orderBy: { id: 'asc' } } }, orderBy: { id: 'asc' } } } });
  }

  /** Equipe interna: a permissão do perfil basta (o controller confere). Produtor: precisa da flag no evento. */
  private async exigirFlag(eventoId: number, flag: PermissaoEvento) {
    const u = contexto.atual().usuario!;
    if (u.tipoUsuario !== 'PRODUTOR') return;
    const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId, usuarioId: u.id } } });
    if (!r) throw new NotFoundException('Evento não encontrado');
    if (!r.permissoes.includes(flag)) throw new ForbiddenException('Sem permissão neste evento para esta ação');
  }
}
