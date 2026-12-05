import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { formatarDinheiro } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EmailService } from '../email/email.service';
import { EstruturaService } from '../estrutura/estrutura.service';
import { Gateway, type StatusCobranca } from '../pagamentos/gateway';
import { PrismaService } from '../prisma/prisma.service';
import { conteudoQr, gerarCodigo } from '../vendas/codigos';
import { VendasService } from '../vendas/vendas.service';
import type { ClienteReq } from './cliente.guard';
import { gerarPdfIngressos } from './ingresso-pdf';
import type { CheckoutDto } from './loja.dto';
import { VitrineService } from './vitrine.service';

const incluirPedidoSite = {
  evento: { select: { id: true, nome: true, slug: true, dataShow: true, aberturaCasa: true, local: { select: { nome: true, rua: true, numero: true, bairro: true, cidade: true, uf: true } } } },
  modoEntrega: { select: { id: true, nome: true, tipo: true, instrucoes: true } },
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
type PedidoSite = Prisma.PedidoGetPayload<{ include: typeof incluirPedidoSite }>;

/**
 * Compra no site: o checkout reserva os lugares (pedido "aguardando pagamento", estoque já baixado)
 * por `RESERVA_MINUTOS`; o gateway confirma (webhook ou cartão aprovado na hora) e só então nascem os
 * ingressos e sai o e-mail com o e-ticket. Reserva não paga expira sozinha e devolve o estoque.
 */
@Injectable()
export class CheckoutService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Checkout');
  private readonly reservaMinutos: number;
  private readonly segredoQr: string;
  private readonly siteUrl: string;
  private relogio?: NodeJS.Timeout;
  private expirando = false;
  private ultimaExpiracao = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly vendas: VendasService,
    private readonly estrutura: EstruturaService,
    private readonly vitrine: VitrineService,
    private readonly auditoria: AuditoriaService,
    private readonly gateway: Gateway,
    private readonly email: EmailService,
    config: ConfigService,
  ) {
    this.reservaMinutos = Number(config.get('RESERVA_MINUTOS', 15));
    this.segredoQr = config.getOrThrow('QR_HMAC_SECRET');
    this.siteUrl = config.get('SITE_URL', 'http://localhost:3001');
  }

  onModuleInit() {
    // Na Vercel (sem servidor sempre ligado) não há relógio: a expiração roda pelo cron
    // (/api/loja/tarefas/expirar) e antes de cada checkout ou consulta de pedido (expirarSeHora).
    if (process.env.VERCEL) return;
    // A cada minuto devolve ao estoque as reservas vencidas.
    this.relogio = setInterval(() => void this.expirarVencidas().catch((e) => this.log.error(e)), 60_000);
    this.relogio.unref();
  }

  onModuleDestroy() {
    clearInterval(this.relogio);
  }

  async checkout(cliente: ClienteReq, dto: CheckoutDto) {
    if (cliente.status === 'BLOQUEADO') throw new BadRequestException('Sua conta está bloqueada para compras. Fale com o SAC');
    await this.expirarSeHora();
    const site = await this.vitrine.pontoSite();
    let pedidoId = 0;
    for (let tentativa = 1; ; tentativa++) {
      try {
        pedidoId = await this.prisma.$transaction(
          async (tx) => {
            await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${dto.eventoId} FOR UPDATE`;
            const ev = await this.vendas.eventoVendavel(tx, dto.eventoId, site.id);
            const forma = ev.formasPagamento.find((f) => f.formaPagamento.id === dto.formaPagamentoId)?.formaPagamento;
            if (!forma || !['PIX', 'CREDITO'].includes(forma.tipo)) throw new BadRequestException('Forma de pagamento não aceita no site para este evento');
            if (forma.tipo === 'CREDITO' && !dto.cartaoToken) throw new BadRequestException('Informe os dados do cartão');
            const modo = await tx.eventoModoEntrega.findUnique({ where: { eventoId_modoEntregaId: { eventoId: ev.id, modoEntregaId: dto.modoEntregaId } }, include: { modoEntrega: true } });
            if (!modo || !modo.modoEntrega.ativo || (modo.dataLimite && modo.dataLimite < new Date())) throw new BadRequestException('Modo de entrega não disponível para este evento');
            if (modo.modoEntrega.exigeEndereco) throw new BadRequestException('Entrega com endereço ainda não está disponível no site');
            const pendente = await tx.pedido.findFirst({ where: { eventoId: ev.id, clienteId: cliente.id, status: 'AGUARDANDO_PAGAMENTO' }, select: { codigo: true } });
            if (pendente) throw new ConflictException(`Você já tem o pedido ${pendente.codigo} aguardando pagamento neste evento: pague ou espere ele expirar`);

            const est = await this.estrutura.carregar(ev.id, tx);
            const r = await this.vendas.reservarItens(tx, ev, est, site.id, cliente, dto.itens);
            const expiraEm = new Date(Date.now() + this.reservaMinutos * 60_000);
            const pedido = await tx.pedido.create({
              data: {
                codigo: gerarCodigo(8),
                eventoId: ev.id,
                clienteId: cliente.id,
                pontoVendaId: site.id,
                modoEntregaId: modo.modoEntregaId,
                status: 'AGUARDANDO_PAGAMENTO',
                subtotal: r.subtotal,
                taxas: r.taxas,
                total: r.total,
                comissao: r.comissao,
                quantidade: r.quantidade,
                expiraEm,
              },
            });
            for (const i of r.calculados) {
              await tx.pedidoItem.create({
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
                  titulares: i.titulares,
                },
              });
            }
            await tx.pagamento.create({
              data: { pedidoId: pedido.id, formaPagamentoId: forma.id, valor: r.total, parcelas: forma.tipo === 'CREDITO' ? (dto.parcelas ?? 1) : 1, status: 'PENDENTE', gateway: this.gateway.nome },
            });
            await this.vendas.marcarSeEsgotou(tx, ev.id);
            await this.auditoria.registrar({
              acao: 'RESERVAR',
              entidade: 'Pedido',
              entidadeId: pedido.id,
              depois: {
                codigo: pedido.codigo,
                evento: ev.nome,
                cliente: cliente.nome,
                itens: r.calculados.map((i) => `${i.quantidade}× ${i.area.nome} · ${i.mod.nome}`).join(', '),
                total: formatarDinheiro(r.total),
                pagamento: forma.nome,
                expiraEm: expiraEm.toISOString(),
              },
              tx,
            });
            return pedido.id;
          },
          { timeout: 20_000, maxWait: 20_000 },
        );
        break;
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && tentativa < 3) continue;
        throw e;
      }
    }

    const p = await this.prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId }, include: incluirPedidoSite });
    const pg = p.pagamentos[0];
    if (p.total === 0) {
      await this.prisma.pagamento.update({ where: { id: pg.id }, data: { codigoTransacao: `gratis_${p.codigo}` } });
      await this.confirmar(`gratis_${p.codigo}`);
      return this.meuPedido(cliente.id, p.codigo);
    }
    let cobranca;
    try {
      cobranca = await this.gateway.criarCobranca({
        pedidoCodigo: p.codigo,
        valor: p.total,
        metodo: pg.formaPagamento.tipo === 'PIX' ? 'PIX' : 'CARTAO',
        parcelas: pg.parcelas,
        descricao: `${p.evento.nome} - pedido ${p.codigo}`,
        expiraEm: p.expiraEm!,
        cliente: { nome: cliente.nome, email: cliente.email, cpf: cliente.cpf },
        cartaoToken: dto.cartaoToken,
      });
    } catch (e) {
      this.log.error(`Gateway falhou no pedido ${p.codigo}: ${(e as Error).message}`);
      await this.liberar(p.id, 'CANCELADO', 'Falha ao iniciar o pagamento');
      throw new BadRequestException('Não foi possível iniciar o pagamento agora. Tente de novo em instantes');
    }
    await this.prisma.pagamento.update({
      where: { id: pg.id },
      data: { codigoTransacao: cobranca.codigoTransacao, dadosGateway: cobranca.dados as Prisma.InputJsonValue },
    });
    if (cobranca.status === 'PAGO') await this.confirmar(cobranca.codigoTransacao);
    if (cobranca.status === 'RECUSADO') {
      await this.liberar(p.id, 'RECUSADO', String(cobranca.dados.motivo ?? 'Pagamento recusado'));
      throw new BadRequestException(`Pagamento recusado: ${String(cobranca.dados.motivo ?? 'tente outro cartão')}`);
    }
    return this.meuPedido(cliente.id, p.codigo);
  }

  /** Aviso do gateway (webhook ou simulador). Idempotente: o mesmo aviso pode chegar mais de uma vez. */
  async aviso(codigoTransacao: string, status: StatusCobranca) {
    if (status === 'PAGO') return this.confirmar(codigoTransacao);
    const pg = await this.prisma.pagamento.findUnique({ where: { codigoTransacao } });
    if (!pg) throw new NotFoundException('Transação não encontrada');
    if (pg.status === 'PENDENTE' && (status === 'RECUSADO' || status === 'CANCELADO')) {
      await this.liberar(pg.pedidoId, status, status === 'RECUSADO' ? 'Pagamento recusado' : 'Pagamento cancelado');
    }
  }

  /** Pagamento confirmado: pedido pago, ingressos emitidos e e-mail com o e-ticket. */
  async confirmar(codigoTransacao: string) {
    const pg = await this.prisma.pagamento.findUnique({ where: { codigoTransacao }, include: { pedido: { select: { eventoId: true } } } });
    if (!pg) throw new NotFoundException('Transação não encontrada');
    const enviar = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${pg.pedido.eventoId} FOR UPDATE`;
        await tx.$queryRaw`SELECT id FROM "Pedido" WHERE id = ${pg.pedidoId} FOR UPDATE`;
        const p = await tx.pedido.findUniqueOrThrow({ where: { id: pg.pedidoId }, include: { itens: true } });
        const pagamento = await tx.pagamento.findUniqueOrThrow({ where: { id: pg.id } });
        if (pagamento.status === 'PAGO') return false; // aviso repetido
        const momento = new Date();
        await tx.pagamento.update({ where: { id: pg.id }, data: { status: 'PAGO', pagoEm: momento } });

        if (p.status === 'EXPIRADO' || (p.status === 'CANCELADO_EMPRESA' && p.motivoCancelamento?.startsWith('Pagamento'))) {
          // Pagou depois do prazo: tenta pegar os lugares de volta; se não houver, fica para estorno.
          for (const i of p.itens) {
            const r = await tx.area.updateMany({ where: { id: i.areaId, quantidadeDisponivel: { gte: i.quantidade } }, data: { quantidadeDisponivel: { decrement: i.quantidade } } });
            if (r.count === 0) {
              // Desfaz o que já tinha voltado a baixar nesta tentativa.
              const anteriores = p.itens.slice(0, p.itens.indexOf(i));
              await this.vendas.devolverEstoque(tx, anteriores);
              await this.auditoria.registrar({ acao: 'PAGO_SEM_LUGAR', entidade: 'Pedido', entidadeId: p.id, depois: { pagamento: `Pago após expirar (${formatarDinheiro(pagamento.valor)}): estornar`, transacao: codigoTransacao }, tx });
              return false;
            }
          }
        } else if (p.status !== 'AGUARDANDO_PAGAMENTO') {
          await this.auditoria.registrar({ acao: 'PAGO_SEM_LUGAR', entidade: 'Pedido', entidadeId: p.id, depois: { pagamento: `Pago com pedido ${p.status} (${formatarDinheiro(pagamento.valor)}): estornar`, transacao: codigoTransacao }, tx });
          return false;
        }

        for (const i of p.itens) {
          const titulares = (Array.isArray(i.titulares) ? i.titulares : []) as { nome?: string; cpf?: string }[];
          const lista = Array.from({ length: i.quantidade }, (_, k) => titulares[k] ?? {});
          await this.vendas.emitirIngressos(tx, i.id, p.eventoId, lista);
        }
        await tx.pedido.update({ where: { id: p.id }, data: { status: 'PAGO', pagoEm: momento, expiraEm: null, motivoCancelamento: null, canceladoEm: null } });
        await this.vendas.marcarSeEsgotou(tx, p.eventoId);
        await this.auditoria.registrar({ acao: 'PAGAMENTO_CONFIRMADO', entidade: 'Pedido', entidadeId: p.id, antes: { status: p.status }, depois: { status: 'PAGO', transacao: codigoTransacao }, tx });
        return true;
      },
      { timeout: 20_000, maxWait: 20_000 },
    );
    if (enviar) {
      // O e-mail não pode desfazer a venda: erro aqui só vai para o log (o cliente baixa pelo site).
      this.enviarIngressos(pg.pedidoId).catch((e) => this.log.error(`E-mail do pedido ${pg.pedidoId}: ${(e as Error).message}`));
    }
  }

  /** Devolve os lugares de um pedido ainda aguardando pagamento (expirou, recusou ou falhou). */
  private async liberar(pedidoId: number, motivoPagamento: 'RECUSADO' | 'CANCELADO' | 'EXPIRADO', texto: string) {
    await this.prisma.$transaction(async (tx) => {
      const base = await tx.pedido.findUniqueOrThrow({ where: { id: pedidoId }, select: { eventoId: true } });
      await tx.$queryRaw`SELECT id FROM "Evento" WHERE id = ${base.eventoId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM "Pedido" WHERE id = ${pedidoId} FOR UPDATE`;
      const p = await tx.pedido.findUniqueOrThrow({ where: { id: pedidoId }, include: { itens: true } });
      if (p.status !== 'AGUARDANDO_PAGAMENTO') return;
      await this.vendas.devolverEstoque(tx, p.itens);
      await tx.pagamento.updateMany({ where: { pedidoId, status: 'PENDENTE' }, data: { status: motivoPagamento === 'RECUSADO' ? 'RECUSADO' : 'CANCELADO' } });
      const status = motivoPagamento === 'EXPIRADO' ? 'EXPIRADO' : 'CANCELADO_EMPRESA';
      await tx.pedido.update({ where: { id: pedidoId }, data: { status, canceladoEm: new Date(), motivoCancelamento: texto } });
      await this.estrutura.reabrirSeEsgotado(tx, p.eventoId);
      await this.auditoria.registrar({ acao: motivoPagamento === 'EXPIRADO' ? 'EXPIRAR' : 'LIBERAR', entidade: 'Pedido', entidadeId: pedidoId, antes: { status: p.status }, depois: { status, motivo: texto }, tx });
    });
  }

  /** Reservas vencidas voltam para o estoque (rodado a cada minuto; público para os testes). */
  /** No máximo uma vez a cada 30 s por instância: barato o bastante para chamar em toda compra. */
  async expirarSeHora() {
    if (Date.now() - this.ultimaExpiracao < 30_000) return;
    this.ultimaExpiracao = Date.now();
    await this.expirarVencidas().catch((e) => this.log.error(e));
  }

  async expirarVencidas() {
    if (this.expirando) return 0;
    this.expirando = true;
    try {
      const vencidos = await this.prisma.pedido.findMany({ where: { status: 'AGUARDANDO_PAGAMENTO', expiraEm: { lt: new Date() } }, select: { id: true }, take: 200 });
      for (const v of vencidos) await this.liberar(v.id, 'EXPIRADO', 'O prazo para pagar acabou');
      return vencidos.length;
    } finally {
      this.expirando = false;
    }
  }

  // ---------- conta do cliente ----------

  async meusPedidos(clienteId: number) {
    return this.prisma.pedido.findMany({
      where: { clienteId },
      orderBy: { id: 'desc' },
      take: 50,
      select: {
        codigo: true, status: true, total: true, quantidade: true, criadoEm: true, expiraEm: true,
        evento: { select: { nome: true, slug: true, dataShow: true, local: { select: { nome: true, cidade: true, uf: true } } } },
      },
    });
  }

  async meuPedido(clienteId: number, codigo: string) {
    await this.expirarSeHora();
    const p = await this.prisma.pedido.findFirst({ where: { codigo: codigo.toUpperCase(), clienteId }, include: incluirPedidoSite });
    if (!p) throw new NotFoundException('Pedido não encontrado');
    return this.paraCliente(p);
  }

  async pdf(clienteId: number, codigo: string) {
    const p = await this.prisma.pedido.findFirst({ where: { codigo: codigo.toUpperCase(), clienteId }, include: incluirPedidoSite });
    if (!p) throw new NotFoundException('Pedido não encontrado');
    if (p.status !== 'PAGO') throw new BadRequestException('Os ingressos ficam disponíveis depois da confirmação do pagamento');
    return { nome: `ingressos-${p.codigo}.pdf`, conteudo: await this.gerarPdf(p) };
  }

  private paraCliente(p: PedidoSite) {
    const pago = p.status === 'PAGO';
    return {
      codigo: p.codigo,
      status: p.status,
      subtotal: p.subtotal,
      taxas: p.taxas,
      total: p.total,
      quantidade: p.quantidade,
      criadoEm: p.criadoEm,
      pagoEm: p.pagoEm,
      expiraEm: p.expiraEm,
      motivo: p.status === 'PAGO' ? null : p.motivoCancelamento,
      evento: p.evento,
      modoEntrega: p.modoEntrega,
      itens: p.itens.map((i) => ({
        area: i.area.nome,
        modalidade: i.modalidade.nome,
        quantidade: i.quantidade,
        totalUnitario: i.totalUnitario,
        taxaUnitaria: i.taxaUnitaria,
        // QR só para pedido pago e ingresso válido.
        ingressos: pago
          ? i.ingressos.map((x) => ({ codigo: x.codigo, status: x.status, nomeTitular: x.nomeTitular, qr: x.status === 'VALIDO' ? conteudoQr(x.codigo, this.segredoQr) : null }))
          : [],
      })),
      pagamento: p.pagamentos.map((g) => ({
        forma: g.formaPagamento.nome,
        tipo: g.formaPagamento.tipo,
        valor: g.valor,
        parcelas: g.parcelas,
        status: g.status,
        // PIX copia e cola só enquanto dá para pagar.
        pix: g.status === 'PENDENTE' && p.status === 'AGUARDANDO_PAGAMENTO' ? (g.dadosGateway as { pixCopiaECola?: string } | null)?.pixCopiaECola ?? null : null,
        codigoTransacao: g.status === 'PENDENTE' ? g.codigoTransacao : null,
      })),
    };
  }

  private async gerarPdf(p: PedidoSite) {
    const l = p.evento.local;
    const endereco = [l.rua && `${l.rua}${l.numero ? `, ${l.numero}` : ''}`, l.bairro, `${l.cidade}/${l.uf}`].filter(Boolean).join(' · ');
    return gerarPdfIngressos(
      p.itens.flatMap((i) =>
        i.ingressos
          .filter((x) => x.status === 'VALIDO')
          .map((x) => ({
            evento: p.evento.nome,
            data: p.evento.dataShow,
            local: l.nome,
            endereco,
            area: i.area.nome,
            modalidade: i.modalidade.nome,
            titular: x.nomeTitular,
            valor: formatarDinheiro(i.totalUnitario),
            codigo: x.codigo,
            qr: conteudoQr(x.codigo, this.segredoQr),
            pedido: p.codigo,
          })),
      ),
    );
  }

  private async enviarIngressos(pedidoId: number) {
    const p = await this.prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId }, include: { ...incluirPedidoSite, cliente: { select: { nome: true, email: true } } } });
    if (!p.cliente?.email) return;
    const pdf = await this.gerarPdf(p);
    const data = p.evento.dataShow.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    await this.email.enviar({
      para: p.cliente.email,
      assunto: `Seus ingressos: ${p.evento.nome} (pedido ${p.codigo})`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px">
<h2 style="margin:0 0 8px">Compra confirmada!</h2>
<p>Olá, ${esc(p.cliente.nome.split(' ')[0])}. Seus ingressos estão no PDF anexo e também na sua conta no site.</p>
<p><strong>${esc(p.evento.nome)}</strong><br>${esc(data)}<br>${esc(p.evento.local.nome)} · ${esc(p.evento.local.cidade)}/${esc(p.evento.local.uf)}</p>
<p>Pedido <strong>${p.codigo}</strong> · ${p.quantidade} ingresso(s) · ${formatarDinheiro(p.total)}</p>
<p><a href="${this.siteUrl}/conta/pedidos/${p.codigo}">Ver meus ingressos</a></p>
<p style="color:#666;font-size:12px">Cada QR vale uma entrada. Não compartilhe nem publique seus ingressos.</p>
</div>`,
      anexos: [{ nome: `ingressos-${p.codigo}.pdf`, conteudo: pdf, tipo: 'application/pdf' }],
    });
    await this.auditoria.registrar({ acao: 'EMAIL_INGRESSOS', entidade: 'Pedido', entidadeId: p.id, depois: { email: p.cliente.email } });
  }
}
