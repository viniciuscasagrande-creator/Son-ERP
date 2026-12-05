import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, TipoIngresso, TipoPedido } from '@prisma/client';
import { calcularPreco, cpfValido, formatarDinheiro, somenteDigitos } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CaixaService } from '../caixa/caixa.service';
import { contexto } from '../common/contexto';
import { EstruturaService } from '../estrutura/estrutura.service';
import { Gateway } from '../pagamentos/gateway';
import { PrismaService } from '../prisma/prisma.service';
import { conteudoQr, gerarCodigo } from './codigos';
import { CancelarPedidoDto, PesquisarPedidosDto, VenderDto } from './vendas.dto';

/** Pedidos que ocupam lugar (contam para estoque, cota de meia e limite por CPF). */
const ATIVOS = ['PAGO', 'AGUARDANDO_PAGAMENTO'] as const;

const incluirPedido = {
  evento: { select: { id: true, nome: true, dataShow: true, aberturaCasa: true, classificacaoEtaria: true, local: { select: { nome: true, rua: true, numero: true, bairro: true, cidade: true, uf: true } } } },
  cliente: { select: { id: true, nome: true, cpf: true, email: true, celular: true } },
  pontoVenda: { select: { id: true, nome: true } },
  vendedor: { select: { id: true, nome: true } },
  canceladoPor: { select: { id: true, nome: true } },
  modoEntrega: { select: { id: true, nome: true } },
  itens: {
    include: {
      area: { select: { id: true, nome: true } },
      modalidade: { select: { id: true, nome: true, tipo: true } },
      ingressos: { orderBy: { id: 'asc' }, include: { validadoPor: { select: { id: true, nome: true } } } },
    },
    orderBy: { id: 'asc' },
  },
  pagamentos: { include: { formaPagamento: { select: { id: true, nome: true, tipo: true } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.PedidoInclude;

type PedidoCompleto = Prisma.PedidoGetPayload<{ include: typeof incluirPedido }>;

/** Pago, ou tickets de promotor ainda com ele (consignados): os ingressos valem e podem ser impressos. */
const temIngressosAtivos = (p: { status: string; tipo: string }) => p.status === 'PAGO' || (p.tipo === 'PROMOTOR' && p.status === 'AGUARDANDO_PAGAMENTO');

type ItemPedidoEntrada = { areaId: number; modalidadeId: number; quantidade: number; titulares?: { nome?: string; cpf?: string }[] };

/** Permissão global e flags por evento que dão acesso aos pedidos de cortesia e de promotor. */
const ACESSO_TICKET: Partial<Record<TipoPedido, { permissao: string; flags: string[] }>> = {
  CORTESIA: { permissao: 'ticket.cortesia', flags: ['imprimir-cortesias'] },
  PROMOTOR: { permissao: 'ticket.promotor', flags: ['imprimir-tickets-promotor', 'receber-tickets-promotor', 'cancelar-tickets-promotor'] },
};

const agora = () => new Date();
/** "2026-12-04" vale o dia inteiro (no fuso do servidor); data com hora vale como veio. */
const inicioDoDia = (d: string) => new Date(d.length === 10 ? `${d}T00:00:00` : d);
const fimDoDia = (d: string) => new Date(d.length === 10 ? `${d}T23:59:59.999` : d);

/** Bilheteria (PDV): eventos à venda no ponto do caixa, painel de preços e a venda em si. */
@Injectable()
export class VendasService {
  private readonly segredoQr: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly caixa: CaixaService,
    private readonly estrutura: EstruturaService,
    private readonly auditoria: AuditoriaService,
    private readonly gateway: Gateway,
    config: ConfigService,
  ) {
    this.segredoQr = config.getOrThrow('QR_HMAC_SECRET');
  }

  /** Eventos que o ponto de venda do caixa pode vender agora. */
  async eventosDisponiveis(busca?: string) {
    const c = await this.caixa.exigirAberto();
    const hoje = agora();
    const eventos = await this.prisma.evento.findMany({
      where: {
        status: 'PARA_VENDA',
        pontosVenda: { some: { pontoVendaId: c.pontoVendaId } },
        inicioVenda: { lte: hoje },
        OR: [{ fimVenda: null }, { fimVenda: { gte: hoje } }],
        ...(busca ? { nome: { contains: busca.trim(), mode: 'insensitive' as const } } : {}),
      },
      orderBy: { dataShow: 'asc' },
      take: 100,
      select: { id: true, nome: true, dataShow: true, local: { select: { nome: true, cidade: true, uf: true } } },
    });
    return { caixa: { id: c.id, pontoVenda: c.pontoVenda }, eventos };
  }

  /** Tudo que a tela de venda precisa de um evento: preços do ponto, estoque, venda rápida, pagamentos. */
  async painel(eventoId: number) {
    const c = await this.caixa.exigirAberto();
    const ev = await this.eventoVendavel(this.prisma, eventoId, c.pontoVendaId);
    const est = await this.estrutura.carregar(eventoId);
    const linhas = [];
    for (const area of est.areas.filter((a) => a.folha)) {
      const taxa = this.estrutura.taxaEfetiva(est, area, c.pontoVendaId);
      const bloqueada = this.estrutura.bloqueadaNaArvore(est, area);
      for (const m of est.modalidades) {
        const p = area.precos.find((x) => x.eventoModalidadeId === m.id);
        if (!p || !m.habilitada) continue;
        linhas.push({
          areaId: area.id,
          area: this.estrutura.caminho(est, area),
          cor: area.cor,
          nominal: area.nominal,
          disponivel: area.quantidadeDisponivel,
          bloqueada,
          modalidadeId: m.id,
          modalidade: m.nome,
          tipoModalidade: m.tipo,
          ...calcularPreco(p.valor, taxa?.taxa, m.taxaPorDentro),
        });
      }
    }
    const cotas = await this.cotasMeia(this.prisma, eventoId);
    return {
      evento: {
        id: ev.id,
        nome: ev.nome,
        dataShow: ev.dataShow,
        local: ev.local,
        maxPorPedido: ev.maxPorPedido,
        maxPorCpf: ev.maxPorCpf,
        avisoVenda: ev.avisoVenda,
        classificacaoEtaria: ev.classificacaoEtaria,
      },
      linhas,
      vendaRapida: est.vendaRapida.map((v) => ({ areaId: v.areaId, modalidadeId: v.eventoModalidadeId })),
      formasPagamento: ev.formasPagamento.map((f) => f.formaPagamento),
      cotas,
    };
  }

  /**
   * A venda, numa transação só: trava o evento (vendas do mesmo evento entram em fila),
   * confere janela, limites, cota de meia e preço do momento, baixa o estoque sem nunca deixar
   * negativo, grava pedido, itens, ingressos, pagamentos e o movimento do caixa.
   */
  async vender(dto: VenderDto) {
    const u = contexto.atual().usuario!;
    for (let tentativa = 1; ; tentativa++) {
      try {
        const pedidoId = await this.prisma.$transaction(
          async (tx) => {
            const c = await this.caixa.exigirAberto(tx);
            await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${dto.eventoId} FOR UPDATE`;
            const ev = await this.eventoVendavel(tx, dto.eventoId, c.pontoVendaId);
            const est = await this.estrutura.carregar(dto.eventoId, tx);
            const cliente = dto.clienteId ? await tx.cliente.findUnique({ where: { id: dto.clienteId } }) : null;
            if (dto.clienteId && !cliente) throw new BadRequestException('Cliente não encontrado');
            if (cliente?.status === 'BLOQUEADO') throw new BadRequestException('Cliente bloqueado: veja os comentários do cadastro');

            const r = await this.reservarItens(tx, ev, est, c.pontoVendaId, cliente, dto.itens);
            const { calculados, quantidade, subtotal, taxas, total, comissao } = r;
            const pagamentos = this.validarPagamentos(dto, ev.formasPagamento.map((f) => f.formaPagamento), total);

            const momento = agora();
            const pedido = await tx.pedido.create({
              data: {
                codigo: gerarCodigo(8),
                eventoId: ev.id,
                clienteId: cliente?.id ?? null,
                pontoVendaId: c.pontoVendaId,
                vendedorId: u.id,
                caixaId: c.id,
                status: 'PAGO',
                subtotal,
                taxas,
                total,
                comissao,
                quantidade,
                pagoEm: momento,
              },
            });
            for (const i of calculados) {
              const item = await tx.pedidoItem.create({
                data: {
                  pedidoId: pedido.id,
                  areaId: i.area.id,
                  eventoModalidadeId: i.mod.id,
                  quantidade: i.quantidade,
                  valorUnitario: i.valores.preco,
                  taxaUnitaria: i.valores.taxa,
                  totalUnitario: i.valores.total,
                  comissaoUnitaria: i.valores.comissao,
                  taxaPorDentro: i.mod.taxaPorDentro,
                },
              });
              await this.emitirIngressos(tx, item.id, ev.id, i.titulares);
            }
            for (const p of pagamentos) {
              await tx.pagamento.create({ data: { ...p, pedidoId: pedido.id, status: 'PAGO', pagoEm: momento } });
              await tx.movimentoCaixa.create({
                data: { caixaId: c.id, tipo: 'VENDA', formaPagamentoId: p.formaPagamentoId, valor: p.valor, pedidoId: pedido.id, usuarioId: u.id },
              });
            }

            await this.marcarSeEsgotou(tx, ev.id);
            await this.auditoria.registrar({
              acao: 'VENDER',
              entidade: 'Pedido',
              entidadeId: pedido.id,
              depois: {
                codigo: pedido.codigo,
                evento: ev.nome,
                itens: calculados.map((i) => `${i.quantidade}× ${i.area.nome} · ${i.mod.nome}`).join(', '),
                total: formatarDinheiro(total),
                pagamentos: pagamentos.map((p) => `${ev.formasPagamento.find((f) => f.formaPagamento.id === p.formaPagamentoId)?.formaPagamento.nome} ${formatarDinheiro(p.valor)}`).join(', '),
              },
              tx,
            });
            return pedido.id;
          },
          { timeout: 20_000, maxWait: 20_000 },
        );
        return this.pedido(pedidoId);
      } catch (e) {
        // Código repetido (muito raro): tenta de novo com outro.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && tentativa < 3) continue;
        throw e;
      }
    }
  }

  /** Detalhe do pedido com o conteúdo do QR de cada ingresso. Vendedor vê os seus; `vendas.ver` vê todos. */
  async pedido(id: number) {
    const p = await this.prisma.pedido.findUnique({ where: { id }, include: incluirPedido });
    if (!p) throw new NotFoundException('Pedido não encontrado');
    await this.garantirAcessoPedido(p);
    return this.comQr(p);
  }

  /** Vários pedidos de uma vez, na ordem pedida (impressão em lote). */
  async lote(ids: number[]) {
    const lista = await this.prisma.pedido.findMany({ where: { id: { in: ids } }, include: incluirPedido });
    if (lista.length !== new Set(ids).size) throw new NotFoundException('Pedido não encontrado');
    for (const p of lista) await this.garantirAcessoPedido(p);
    const porId = new Map(lista.map((p) => [p.id, p]));
    return [...new Set(ids)].map((id) => this.comQr(porId.get(id)!));
  }

  /** Registra a impressão de vários pedidos (só entram os pagos com ingresso válido; os outros são ignorados). */
  async impressaoLote(ids: number[]) {
    const lista = await this.lote(ids);
    const pagos = lista.filter((p) => temIngressosAtivos(p) && p.itens.some((i) => i.ingressos.some((x) => x.status === 'VALIDO')));
    for (const p of pagos) await this.registrarImpressao(p.id);
    return { impressos: pagos.length, ignorados: lista.length - pagos.length };
  }

  async vendedores() {
    return this.prisma.usuario.findMany({ where: { vendas: { some: {} } }, select: { id: true, nome: true }, orderBy: { nome: 'asc' } });
  }

  /** Pesquisa de Vendas. Produtor só vê os eventos em que é responsável com a permissão "Vendas". */
  async pesquisar(f: PesquisarPedidosDto) {
    const u = contexto.atual().usuario!;
    const e: Prisma.PedidoWhereInput[] = [];
    if (f.codigo?.trim()) {
      const c = f.codigo.trim().toUpperCase();
      e.push({ OR: [{ codigo: c }, { itens: { some: { ingressos: { some: { codigo: c } } } } }] });
    }
    if (f.cliente?.trim()) {
      const t = f.cliente.trim();
      const d = somenteDigitos(t);
      e.push(d.length >= 3 && /^[\d.\-\s]+$/.test(t) ? { cliente: { cpf: { startsWith: d } } } : { cliente: { nome: { contains: t, mode: 'insensitive' } } });
    }
    if (f.email?.trim()) e.push({ cliente: { email: { contains: f.email.trim(), mode: 'insensitive' } } });
    if (f.formaPagamentoId) e.push({ pagamentos: { some: { formaPagamentoId: f.formaPagamentoId } } });
    if (f.statusPagamento) e.push({ pagamentos: { some: { status: f.statusPagamento } } });
    if (f.transacao?.trim()) {
      const t = f.transacao.trim();
      e.push({ pagamentos: { some: { OR: [{ codigoTransacao: t }, { autorizacao: t }] } } });
    }
    if (f.tipo !== 'TODOS' && (f.tipo || !f.codigo?.trim())) e.push({ tipo: f.tipo ?? 'VENDA' });
    if (f.status) e.push({ status: f.status === 'CANCELADOS' ? { in: ['CANCELADO_CLIENTE', 'CANCELADO_EMPRESA', 'ESTORNADO'] } : f.status });
    if (f.de) e.push({ criadoEm: { gte: inicioDoDia(f.de) } });
    if (f.ate) e.push({ criadoEm: { lte: fimDoDia(f.ate) } });
    if (u.tipoUsuario === 'PRODUTOR') e.push({ evento: { responsaveis: { some: { usuarioId: u.id, permissoes: { has: 'vendas' } } } } });
    const where: Prisma.PedidoWhereInput = {
      eventoId: f.eventoId,
      vendedorId: f.vendedorId,
      pontoVendaId: f.pontoVendaId,
      modoEntregaId: f.modoEntregaId,
      AND: e,
    };
    const [itens, total, soma] = await this.prisma.$transaction([
      this.prisma.pedido.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
        select: {
          id: true,
          codigo: true,
          status: true,
          tipo: true,
          destinatario: true,
          total: true,
          quantidade: true,
          criadoEm: true,
          cliente: { select: { id: true, nome: true, cpf: true } },
          evento: { select: { id: true, nome: true, dataShow: true } },
          pontoVenda: { select: { nome: true } },
          vendedor: { select: { nome: true } },
          pagamentos: { select: { valor: true, status: true, formaPagamento: { select: { nome: true } } }, orderBy: { id: 'asc' } },
        },
      }),
      this.prisma.pedido.count({ where }),
      this.prisma.pedido.aggregate({ where: { AND: [where, { status: 'PAGO' }] }, _sum: { total: true, quantidade: true }, _count: true }),
    ]);
    return {
      itens,
      total,
      page: f.page,
      pageSize: f.pageSize,
      pagos: { pedidos: soma._count, ingressos: soma._sum.quantidade ?? 0, valor: soma._sum.total ?? 0 },
    };
  }

  /**
   * Cancela o pedido inteiro: ingressos cancelados, estoque devolvido às áreas, pagamentos estornados
   * (lançados como ESTORNO no caixa aberto de quem cancela; devolver dinheiro exige caixa com saldo)
   * e o evento volta a "Para venda" se estava esgotado. Tudo numa transação.
   */
  async cancelar(id: number, dto: CancelarPedidoDto) {
    const u = contexto.atual().usuario!;
    if (u.tipoUsuario === 'PRODUTOR') throw new ForbiddenException('O cancelamento é feito só pela equipe da Disk');
    const doGateway: { codigoTransacao: string; valor: number }[] = [];
    await this.prisma.$transaction(async (tx) => {
      const base = await tx.pedido.findUnique({ where: { id }, select: { eventoId: true } });
      if (!base) throw new NotFoundException('Pedido não encontrado');
      // Mesma ordem de travas da venda (evento, depois pedido) para não haver impasse.
      await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${base.eventoId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Pedido" WHERE id = ${id} FOR UPDATE`;
      const p = await tx.pedido.findUniqueOrThrow({ where: { id }, include: incluirPedido });
      if (p.status !== 'PAGO' && p.status !== 'AGUARDANDO_PAGAMENTO') throw new BadRequestException('Este pedido já está cancelado');
      const ingressos = p.itens.flatMap((i) => i.ingressos);
      const usados = ingressos.filter((x) => x.status === 'UTILIZADO').length;
      if (usados) throw new BadRequestException(`${usados} ingresso(s) deste pedido já entraram no evento; ele não pode ser cancelado`);

      const pagos = p.pagamentos.filter((x) => x.status === 'PAGO');
      // Pagamentos do site voltam pelo gateway (o dinheiro não passa por caixa nenhum).
      for (const x of pagos) if (x.gateway && x.codigoTransacao) doGateway.push({ codigoTransacao: x.codigoTransacao, valor: x.valor });
      const caixa = pagos.length > 0 && pagos.every((x) => x.gateway) ? null : await tx.caixa.findFirst({ where: { usuarioId: u.id, status: 'ABERTO' } });
      const dinheiro = pagos.filter((x) => x.formaPagamento.tipo === 'DINHEIRO').reduce((s, x) => s + x.valor, 0);
      if (dinheiro > 0) {
        if (!caixa) throw new BadRequestException(`Este pedido tem ${formatarDinheiro(dinheiro)} em dinheiro: abra o seu caixa para devolver (menu Caixa)`);
        const { dinheiroEsperado } = await this.caixa.resumo(caixa.id, tx);
        if (dinheiro > dinheiroEsperado) {
          throw new BadRequestException(`Não há dinheiro suficiente no caixa para devolver ${formatarDinheiro(dinheiro)} (na gaveta: ${formatarDinheiro(dinheiroEsperado)})`);
        }
      }

      await this.devolverEstoque(tx, p.itens);
      await tx.ingresso.updateMany({ where: { id: { in: ingressos.filter((x) => x.status === 'VALIDO').map((x) => x.id) } }, data: { status: 'CANCELADO' } });
      if (pagos.length) await tx.pagamento.updateMany({ where: { id: { in: pagos.map((x) => x.id) } }, data: { status: 'ESTORNADO' } });
      if (caixa) {
        for (const pg of pagos) {
          await tx.movimentoCaixa.create({
            data: { caixaId: caixa.id, tipo: 'ESTORNO', formaPagamentoId: pg.formaPagamentoId, valor: pg.valor, pedidoId: p.id, usuarioId: u.id, descricao: `Cancelamento do pedido ${p.codigo}` },
          });
        }
      }
      const status = dto.origem === 'CLIENTE' ? 'CANCELADO_CLIENTE' : 'CANCELADO_EMPRESA';
      await tx.pedido.update({ where: { id }, data: { status, canceladoEm: agora(), canceladoPorId: u.id, motivoCancelamento: dto.motivo.trim() } });
      await this.estrutura.reabrirSeEsgotado(tx, p.eventoId);
      await this.auditoria.registrar({
        acao: 'CANCELAR',
        entidade: 'Pedido',
        entidadeId: id,
        antes: { status: p.status },
        depois: {
          status,
          motivo: dto.motivo.trim(),
          estorno: pagos.map((x) => `${x.formaPagamento.nome} ${formatarDinheiro(x.valor)}`).join(', ') || null,
          caixa: caixa ? `Caixa ${caixa.id}` : doGateway.length ? `estorno pelo gateway (${this.gateway.nome})` : pagos.length ? 'sem caixa aberto (estorno pelo financeiro)' : null,
        },
        tx,
      });
    });
    for (const g of doGateway) {
      // Falha aqui não desfaz o cancelamento: fica no log para o financeiro conferir.
      await this.gateway.estornar(g.codigoTransacao, g.valor).catch((e: Error) => {
        new Logger('Vendas').error(`Estorno no gateway falhou (${g.codigoTransacao}): ${e.message}`);
        return this.auditoria.registrar({ acao: 'ESTORNO_FALHOU', entidade: 'Pedido', entidadeId: id, depois: { transacao: g.codigoTransacao, erro: e.message } });
      });
    }
    return this.pedido(id);
  }

  /** Marca os ingressos como impressos (a 2ª impressão em diante fica registrada como reimpressão). */
  async registrarImpressao(id: number, ingressos?: number[]) {
    const p = await this.prisma.pedido.findUnique({ where: { id }, include: incluirPedido });
    if (!p) throw new NotFoundException('Pedido não encontrado');
    await this.garantirAcessoPedido(p);
    if (!temIngressosAtivos(p)) throw new BadRequestException('Só pedidos pagos têm ingressos para imprimir');
    const todos = p.itens.flatMap((i) => i.ingressos).filter((x) => x.status === 'VALIDO');
    const alvo = ingressos?.length ? todos.filter((x) => ingressos.includes(x.id)) : todos;
    if (!alvo.length) throw new BadRequestException('Nenhum ingresso válido para imprimir');
    const reimpressao = alvo.some((x) => x.impressoes > 0);
    await this.prisma.$transaction(async (tx) => {
      await tx.ingresso.updateMany({ where: { id: { in: alvo.map((x) => x.id) } }, data: { impressoes: { increment: 1 }, impressoEm: agora() } });
      await this.auditoria.registrar({
        acao: reimpressao ? 'REIMPRIMIR' : 'IMPRIMIR',
        entidade: 'Pedido',
        entidadeId: id,
        depois: { ingressos: alvo.map((x) => x.codigo).join(', ') },
        tx,
      });
    });
    return this.pedido(id);
  }

  /** Últimos pedidos do cliente (aba Histórico de Pedidos). */
  async doCliente(clienteId: number) {
    return this.prisma.pedido.findMany({
      where: { clienteId },
      orderBy: { id: 'desc' },
      take: 20,
      select: {
        id: true,
        codigo: true,
        status: true,
        total: true,
        quantidade: true,
        criadoEm: true,
        evento: { select: { id: true, nome: true, dataShow: true } },
        pontoVenda: { select: { nome: true } },
      },
    });
  }

  // ---------- núcleo da venda (balcão e site) ----------

  /**
   * Dentro de uma transação com o evento já travado: junta itens repetidos, calcula o preço do ponto
   * de venda, confere bloqueio, titulares, máximo por pedido e por CPF, cota de meia e baixa o estoque
   * sem nunca deixar negativo.
   */
  async reservarItens(
    tx: Prisma.TransactionClient,
    ev: { id: number; maxPorPedido: number | null; maxPorCpf: number | null },
    est: Awaited<ReturnType<EstruturaService['carregar']>>,
    pontoVendaId: number,
    cliente: { id: number; cpf: string | null } | null,
    itensDto: ItemPedidoEntrada[],
  ) {
    // Itens: junta linhas repetidas (mesma área e modalidade) e calcula o preço de agora.
    const itens = new Map<string, { areaId: number; modalidadeId: number; quantidade: number; titulares: { nome?: string; cpf?: string }[] }>();
    for (const i of itensDto) {
      const k = `${i.areaId}-${i.modalidadeId}`;
      const atual = itens.get(k) ?? { areaId: i.areaId, modalidadeId: i.modalidadeId, quantidade: 0, titulares: [] };
      atual.quantidade += i.quantidade;
      atual.titulares.push(...(i.titulares ?? []));
      itens.set(k, atual);
    }
    const calculados = [...itens.values()].map((i) => {
      const area = est.areas.find((a) => a.id === i.areaId);
      const mod = est.modalidades.find((m) => m.id === i.modalidadeId);
      if (!area || !mod) throw new BadRequestException('Área ou modalidade não encontrada neste evento');
      if (!area.folha) throw new BadRequestException(`"${area.nome}" tem subáreas: escolha uma delas`);
      if (this.estrutura.bloqueadaNaArvore(est, area)) throw new BadRequestException(`"${area.nome}" está bloqueada`);
      if (!mod.habilitada) throw new BadRequestException(`A modalidade ${mod.nome} está desabilitada`);
      const preco = area.precos.find((p) => p.eventoModalidadeId === mod.id);
      if (!preco) throw new BadRequestException(`"${area.nome}" não vende ${mod.nome}`);
      const titulares = this.titulares(area.nome, area.nominal, i.quantidade, i.titulares);
      const valores = calcularPreco(preco.valor, this.estrutura.taxaEfetiva(est, area, pontoVendaId)?.taxa, mod.taxaPorDentro);
      return { ...i, area, mod, titulares, valores };
    });

    const quantidade = calculados.reduce((s, i) => s + i.quantidade, 0);
    if (ev.maxPorPedido && quantidade > ev.maxPorPedido) {
      throw new BadRequestException(`Máximo de ${ev.maxPorPedido} ingressos por pedido`);
    }
    if (ev.maxPorCpf && cliente) {
      const jaTem = await tx.pedidoItem.aggregate({
        where: { pedido: { eventoId: ev.id, status: { in: [...ATIVOS] }, cliente: cliente.cpf ? { cpf: cliente.cpf } : { id: cliente.id } } },
        _sum: { quantidade: true },
      });
      const total = (jaTem._sum.quantidade ?? 0) + quantidade;
      if (total > ev.maxPorCpf) {
        throw new BadRequestException(`Este cliente já tem ${jaTem._sum.quantidade ?? 0} ingresso(s); o máximo por CPF é ${ev.maxPorCpf}`);
      }
    }
    // Cota de meia-entrada (ex.: 40% dos ingressos do evento por modalidade).
    const cotas = await this.cotasMeia(tx, ev.id);
    for (const i of calculados) {
      const cota = cotas.find((x) => x.modalidadeId === i.mod.id);
      const pedidas = calculados.filter((x) => x.mod.id === i.mod.id).reduce((s, x) => s + x.quantidade, 0);
      if (cota && pedidas > cota.restante) {
        throw new BadRequestException(`Cota de ${i.mod.nome} esgotada: restam ${cota.restante} de ${cota.limite}`);
      }
    }

    const subtotal = calculados.reduce((s, i) => s + i.valores.preco * i.quantidade, 0);
    const taxas = calculados.reduce((s, i) => s + i.valores.taxa * i.quantidade, 0);
    const total = calculados.reduce((s, i) => s + i.valores.total * i.quantidade, 0);
    const comissao = calculados.reduce((s, i) => s + i.valores.comissao * i.quantidade, 0);
    
    await this.baixarEstoque(tx, calculados);
    return { calculados, quantidade, subtotal, taxas, total, comissao };
  }

  /** Estoque: baixa condicional; se outra venda levou antes, nada é alterado e a operação para. */
  async baixarEstoque(tx: Prisma.TransactionClient, itens: { area: { id: number; nome: string }; quantidade: number }[]) {
    for (const i of itens) {
      const r = await tx.area.updateMany({
        where: { id: i.area.id, quantidadeDisponivel: { gte: i.quantidade } },
        data: { quantidadeDisponivel: { decrement: i.quantidade } },
      });
      if (r.count === 0) {
        const atual = await tx.area.findUniqueOrThrow({ where: { id: i.area.id } });
        throw new ConflictException(
          atual.quantidadeDisponivel === 0 ? `"${i.area.nome}" esgotou` : `"${i.area.nome}" tem só ${atual.quantidadeDisponivel} ingresso(s)`,
        );
      }
    }
  }

  async emitirIngressos(
    tx: Prisma.TransactionClient,
    pedidoItemId: number,
    eventoId: number,
    titulares: { nome?: string; cpf?: string }[],
    tipo: TipoIngresso = 'VENDA',
  ) {
    await tx.ingresso.createMany({
      data: titulares.map((t) => ({
        codigo: gerarCodigo(12),
        pedidoItemId,
        eventoId,
        tipo,
        nomeTitular: t.nome ?? null,
        cpfTitular: t.cpf ?? null,
      })),
    });
  }

  /** Esgotou tudo: o evento muda para Esgotado (a virada de lote automática é da fase 12). */
  async marcarSeEsgotou(tx: Prisma.TransactionClient, eventoId: number) {
    const restante = await tx.area.count({ where: { eventoId, filhas: { none: {} }, quantidadeDisponivel: { gt: 0 } } });
    if (restante > 0) return;
    const ev = await tx.evento.findUniqueOrThrow({ where: { id: eventoId }, select: { status: true } });
    if (ev.status !== 'PARA_VENDA') return;
    await tx.evento.update({ where: { id: eventoId }, data: { status: 'ESGOTADO' } });
    await this.auditoria.registrar({ acao: 'STATUS_ESGOTADO', entidade: 'Evento', entidadeId: eventoId, antes: { status: 'PARA_VENDA' }, depois: { status: 'ESGOTADO' }, tx });
  }

  /** Devolve a quantidade às áreas (cancelamento e expiração). Chame `estrutura.reabrirSeEsgotado` depois. */
  async devolverEstoque(tx: Prisma.TransactionClient, itens: { areaId: number; quantidade: number }[]) {
    for (const item of itens) {
      await tx.area.update({ where: { id: item.areaId }, data: { quantidadeDisponivel: { increment: item.quantidade } } });
    }
  }

  // ---------- regras ----------

  async eventoVendavel(tx: Prisma.TransactionClient, eventoId: number, pontoVendaId: number) {
    const ev = await tx.evento.findUnique({
      where: { id: eventoId },
      include: {
        local: { select: { nome: true, cidade: true, uf: true } },
        pontosVenda: { select: { pontoVendaId: true } },
        formasPagamento: { include: { formaPagamento: { select: { id: true, nome: true, tipo: true, ativo: true } } } },
      },
    });
    if (!ev) throw new NotFoundException('Evento não encontrado');
    const hoje = agora();
    if (ev.status !== 'PARA_VENDA') throw new BadRequestException(ev.status === 'ESGOTADO' ? 'Evento esgotado' : 'Este evento não está à venda');
    if (!ev.pontosVenda.some((p) => p.pontoVendaId === pontoVendaId)) throw new BadRequestException('Este ponto de venda não vende este evento');
    if (!ev.inicioVenda || ev.inicioVenda > hoje) throw new BadRequestException('As vendas deste evento ainda não começaram');
    if (ev.fimVenda && ev.fimVenda < hoje) throw new BadRequestException('As vendas deste evento já terminaram');
    // Formas de pagamento valem até a data limite de cada uma.
    const formasPagamento = ev.formasPagamento.filter((f) => f.formaPagamento.ativo && (!f.dataLimite || f.dataLimite >= hoje));
    return { ...ev, formasPagamento };
  }

  /** Cota por modalidade com % máximo: limite = % da capacidade do evento; restante = limite − já vendidos. */
  async cotasMeia(tx: Prisma.TransactionClient, eventoId: number) {
    const mods = await tx.eventoModalidade.findMany({ where: { eventoId, percentualMaximo: { not: null } } });
    if (!mods.length) return [];
    const capacidade = await tx.area.aggregate({ where: { eventoId, filhas: { none: {} } }, _sum: { quantidadeInicial: true } });
    const vendidos = await tx.pedidoItem.groupBy({
      by: ['eventoModalidadeId'],
      where: { eventoModalidadeId: { in: mods.map((m) => m.id) }, pedido: { status: { in: [...ATIVOS] } } },
      _sum: { quantidade: true },
    });
    return mods.map((m) => {
      const limite = Math.floor(((capacidade._sum.quantidadeInicial ?? 0) * m.percentualMaximo!) / 100);
      const usados = vendidos.find((v) => v.eventoModalidadeId === m.id)?._sum.quantidade ?? 0;
      return { modalidadeId: m.id, modalidade: m.nome, limite, vendidos: usados, restante: Math.max(0, limite - usados) };
    });
  }

  titulares(area: string, nominal: boolean, quantidade: number, lista: { nome?: string; cpf?: string }[]) {
    if (lista.length > quantidade) throw new BadRequestException(`Mais titulares que ingressos em "${area}"`);
    const saida = Array.from({ length: quantidade }, (_, i) => {
      const nome = lista[i]?.nome?.trim() || undefined;
      const cpf = lista[i]?.cpf?.replace(/\D/g, '') || undefined;
      if (cpf && !cpfValido(cpf)) throw new BadRequestException(`CPF inválido do titular: ${lista[i]?.cpf}`);
      return { nome, cpf };
    });
    if (nominal && saida.some((t) => !t.nome)) throw new BadRequestException(`"${area}" é nominal: informe o nome de cada titular`);
    return saida;
  }

  validarPagamentos(dto: Pick<VenderDto, 'pagamentos'>, formas: { id: number; nome: string; tipo: string }[], total: number) {
    if (total === 0 && dto.pagamentos.length === 0) return [];
    if (!dto.pagamentos.length) throw new BadRequestException('Informe o pagamento');
    const saida = dto.pagamentos.map((p) => {
      const f = formas.find((x) => x.id === p.formaPagamentoId);
      if (!f) throw new BadRequestException('Forma de pagamento não aceita neste evento (ou passou da data limite)');
      if (f.tipo === 'DINHEIRO') {
        if (p.valorRecebido !== undefined && p.valorRecebido < p.valor) throw new BadRequestException('Valor recebido em dinheiro menor que o valor do pagamento');
      } else if (p.valorRecebido !== undefined && p.valorRecebido !== p.valor) {
        throw new BadRequestException(`Troco só existe em dinheiro (${f.nome})`);
      }
      return {
        formaPagamentoId: f.id,
        valor: p.valor,
        valorRecebido: f.tipo === 'DINHEIRO' ? (p.valorRecebido ?? p.valor) : null,
        parcelas: f.tipo === 'CREDITO' ? (p.parcelas ?? 1) : 1,
        autorizacao: p.autorizacao?.trim() || null,
      };
    });
    const soma = saida.reduce((s, p) => s + p.valor, 0);
    if (soma !== total) {
      throw new BadRequestException(`Os pagamentos somam ${formatarDinheiro(soma)}, mas o total é ${formatarDinheiro(total)}`);
    }
    return saida;
  }

  /**
   * Quem pode ver o pedido: `vendas.ver` (produtor: com a flag "Vendas" no evento), o próprio vendedor
   * com caixa, e nos de cortesia e de promotor quem tem a permissão do Ticket (produtor: com a flag do evento).
   */
  async garantirAcessoPedido(p: { vendedorId: number | null; eventoId: number; tipo: TipoPedido }) {
    const u = contexto.atual().usuario!;
    const ticket = ACESSO_TICKET[p.tipo];
    if (u.tipoUsuario === 'PRODUTOR') {
      const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId: p.eventoId, usuarioId: u.id } } });
      if (u.permissoes.includes('vendas.ver') && r?.permissoes.includes('vendas')) return;
      if (ticket && u.permissoes.includes(ticket.permissao) && r?.permissoes.some((f) => ticket.flags.includes(f))) return;
      throw new NotFoundException('Pedido não encontrado');
    }
    if (u.permissoes.includes('vendas.ver')) return;
    if (ticket && u.permissoes.includes(ticket.permissao)) return;
    if (u.permissoes.includes('caixa.operar') && p.vendedorId === u.id) return;
    throw new ForbiddenException('Sem permissão para ver este pedido');
  }

  private comQr(p: PedidoCompleto) {
    return {
      ...p,
      itens: p.itens.map((i) => ({ ...i, ingressos: i.ingressos.map((x) => ({ ...x, qr: conteudoQr(x.codigo, this.segredoQr) })) })),
    };
  }
}
