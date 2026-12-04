import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { calcularPreco, cpfValido, formatarDinheiro } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CaixaService } from '../caixa/caixa.service';
import { contexto } from '../common/contexto';
import { EstruturaService } from '../estrutura/estrutura.service';
import { PrismaService } from '../prisma/prisma.service';
import { conteudoQr, gerarCodigo } from './codigos';
import { VenderDto } from './vendas.dto';

/** Pedidos que ocupam lugar (contam para estoque, cota de meia e limite por CPF). */
const ATIVOS = ['PAGO', 'AGUARDANDO_PAGAMENTO'] as const;

const incluirPedido = {
  evento: { select: { id: true, nome: true, dataShow: true, aberturaCasa: true, classificacaoEtaria: true, local: { select: { nome: true, rua: true, numero: true, bairro: true, cidade: true, uf: true } } } },
  cliente: { select: { id: true, nome: true, cpf: true } },
  pontoVenda: { select: { id: true, nome: true } },
  vendedor: { select: { id: true, nome: true } },
  itens: {
    include: {
      area: { select: { id: true, nome: true } },
      modalidade: { select: { id: true, nome: true, tipo: true } },
      ingressos: { orderBy: { id: 'asc' } },
    },
    orderBy: { id: 'asc' },
  },
  pagamentos: { include: { formaPagamento: { select: { id: true, nome: true, tipo: true } } }, orderBy: { id: 'asc' } },
} satisfies Prisma.PedidoInclude;

type PedidoCompleto = Prisma.PedidoGetPayload<{ include: typeof incluirPedido }>;

const agora = () => new Date();

/** Bilheteria (PDV): eventos à venda no ponto do caixa, painel de preços e a venda em si. */
@Injectable()
export class VendasService {
  private readonly segredoQr: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly caixa: CaixaService,
    private readonly estrutura: EstruturaService,
    private readonly auditoria: AuditoriaService,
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

            // Itens: junta linhas repetidas (mesma área e modalidade) e calcula o preço de agora.
            const itens = new Map<string, { areaId: number; modalidadeId: number; quantidade: number; titulares: { nome?: string; cpf?: string }[] }>();
            for (const i of dto.itens) {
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
              const valores = calcularPreco(preco.valor, this.estrutura.taxaEfetiva(est, area, c.pontoVendaId)?.taxa, mod.taxaPorDentro);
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
            const pagamentos = this.validarPagamentos(dto, ev.formasPagamento.map((f) => f.formaPagamento), total);

            // Estoque: baixa condicional; se outra venda levou antes, nada é alterado e a venda para.
            for (const i of calculados) {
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
              await tx.ingresso.createMany({
                data: i.titulares.map((t) => ({
                  codigo: gerarCodigo(12),
                  pedidoItemId: item.id,
                  eventoId: ev.id,
                  nomeTitular: t.nome ?? null,
                  cpfTitular: t.cpf ?? null,
                })),
              });
            }
            for (const p of pagamentos) {
              await tx.pagamento.create({ data: { ...p, pedidoId: pedido.id, status: 'PAGO', pagoEm: momento } });
              await tx.movimentoCaixa.create({
                data: { caixaId: c.id, tipo: 'VENDA', formaPagamentoId: p.formaPagamentoId, valor: p.valor, pedidoId: pedido.id, usuarioId: u.id },
              });
            }

            // Esgotou tudo: o evento muda para Esgotado (a virada de lote automática é da fase 12).
            const restante = await tx.area.count({ where: { eventoId: ev.id, filhas: { none: {} }, quantidadeDisponivel: { gt: 0 } } });
            if (restante === 0) {
              await tx.evento.update({ where: { id: ev.id }, data: { status: 'ESGOTADO' } });
              await this.auditoria.registrar({ acao: 'STATUS_ESGOTADO', entidade: 'Evento', entidadeId: ev.id, antes: { status: 'PARA_VENDA' }, depois: { status: 'ESGOTADO' }, tx });
            }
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
    this.garantirAcessoPedido(p);
    return this.comQr(p);
  }

  /** Marca os ingressos como impressos (a 2ª impressão em diante fica registrada como reimpressão). */
  async registrarImpressao(id: number, ingressos?: number[]) {
    const p = await this.prisma.pedido.findUnique({ where: { id }, include: incluirPedido });
    if (!p) throw new NotFoundException('Pedido não encontrado');
    this.garantirAcessoPedido(p);
    if (p.status !== 'PAGO') throw new BadRequestException('Só pedidos pagos têm ingressos para imprimir');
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

  // ---------- regras ----------

  private async eventoVendavel(tx: Prisma.TransactionClient, eventoId: number, pontoVendaId: number) {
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
  private async cotasMeia(tx: Prisma.TransactionClient, eventoId: number) {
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

  private titulares(area: string, nominal: boolean, quantidade: number, lista: { nome?: string; cpf?: string }[]) {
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

  private validarPagamentos(dto: VenderDto, formas: { id: number; nome: string; tipo: string }[], total: number) {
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

  private garantirAcessoPedido(p: { vendedorId: number | null }) {
    const u = contexto.atual().usuario!;
    if (u.permissoes.includes('vendas.ver')) return;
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
