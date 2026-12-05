import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResultadoLeitura } from '@prisma/client';
import { timingSafeEqual } from 'node:crypto';
import { ResultadoLeituraRotulo } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { contexto } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';
import { conteudoQr } from '../vendas/codigos';

const QR = /^DI1\.([A-Z0-9]{6,20})\.([A-Za-z0-9_-]{16})$/;

/** Detalhes do ingresso devolvidos à portaria (a modalidade importa: meia-entrada pede documento). */
const incluirIngresso = {
  evento: { select: { id: true, nome: true, dataShow: true } },
  validadoPor: { select: { id: true, nome: true } },
  pedidoItem: {
    select: {
      area: { select: { id: true, nome: true, cor: true } },
      modalidade: { select: { nome: true, tipo: true } },
      pedido: { select: { id: true, codigo: true, status: true, tipo: true, destinatario: true, cliente: { select: { nome: true } } } },
    },
  },
} as const;

/**
 * Portaria: confere o QR (assinatura HMAC) ou o código digitado e marca o ingresso como utilizado, uma
 * única vez. Toda leitura fica registrada. Para portaria sem internet, o aparelho baixa a lista do evento,
 * valida localmente e depois sincroniza: a primeira leitura (pela hora do aparelho) vale.
 */
@Injectable()
export class ValidacaoService {
  private readonly segredoQr: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    config: ConfigService,
  ) {
    this.segredoQr = config.getOrThrow('QR_HMAC_SECRET');
  }

  /** Eventos que o usuário pode validar: não cancelados, de ontem em diante (ou todos, com `passados`). */
  async eventos(passados = false) {
    const u = contexto.atual().usuario!;
    const ontem = new Date(Date.now() - 24 * 3600_000);
    return this.prisma.evento.findMany({
      where: {
        status: { in: ['PARA_VENDA', 'ESGOTADO', 'ENCERRADO'] },
        ...(passados ? {} : { dataShow: { gte: ontem } }),
        ...(u.tipoUsuario === 'PRODUTOR' ? { responsaveis: { some: { usuarioId: u.id, permissoes: { has: 'validacao' } } } } : {}),
      },
      orderBy: [{ dataShow: 'asc' }, { id: 'asc' }],
      take: 100,
      select: { id: true, nome: true, dataShow: true, aberturaCasa: true, status: true, local: { select: { nome: true, cidade: true, uf: true } } },
    });
  }

  /** Lê um QR ou código na portaria do evento. */
  async ler(eventoId: number, conteudo: string, opcoes: { lidoEm?: Date; offline?: boolean } = {}) {
    await this.exigirEvento(eventoId);
    return this.lerSemConferir(eventoId, conteudo, opcoes);
  }

  /** Leituras feitas sem internet, aplicadas na ordem em que aconteceram. */
  async sincronizar(eventoId: number, leituras: { conteudo: string; lidoEm: string }[]) {
    await this.exigirEvento(eventoId);
    const agora = Date.now();
    const ordem = leituras
      .map((l, indice) => ({ ...l, indice, quando: new Date(l.lidoEm) }))
      // Relógio do aparelho adiantado não pode registrar entrada no futuro.
      .map((l) => ({ ...l, quando: l.quando.getTime() > agora ? new Date(agora) : l.quando }))
      .sort((a, b) => a.quando.getTime() - b.quando.getTime());
    const resultados: { indice: number; codigo: string | null; resultado: ResultadoLeitura }[] = [];
    for (const l of ordem) {
      const r = await this.lerSemConferir(eventoId, l.conteudo, { lidoEm: l.quando, offline: true });
      resultados.push({ indice: l.indice, codigo: r.ingresso?.codigo ?? null, resultado: r.resultado });
    }
    resultados.sort((a, b) => a.indice - b.indice);
    return {
      total: resultados.length,
      liberados: resultados.filter((r) => r.resultado === 'LIBERADO').length,
      recusados: resultados.filter((r) => r.resultado !== 'LIBERADO').length,
      resultados,
    };
  }

  /** Lista do evento para validar sem internet (só o necessário para conferir na porta). */
  async offline(eventoId: number) {
    await this.exigirEvento(eventoId);
    const lista = await this.prisma.ingresso.findMany({
      where: { eventoId },
      orderBy: { id: 'asc' },
      select: {
        codigo: true,
        status: true,
        tipo: true,
        nomeTitular: true,
        pedidoItem: { select: { area: { select: { nome: true } }, modalidade: { select: { nome: true, tipo: true } }, pedido: { select: { status: true, tipo: true } } } },
      },
    });
    return {
      eventoId,
      geradoEm: new Date().toISOString(),
      ingressos: lista.map((x) => ({
        codigo: x.codigo,
        // Pedido não pago conta como não liberado também offline.
        status: x.status === 'VALIDO' && !this.pedidoLibera(x.pedidoItem.pedido) ? 'NAO_PAGO' : x.status,
        tipo: x.tipo,
        titular: x.nomeTitular,
        area: x.pedidoItem.area.nome,
        modalidade: x.pedidoItem.modalidade.nome,
        meia: x.pedidoItem.modalidade.tipo !== 'INTEIRA',
      })),
    };
  }

  /** Entradas até agora: total e por área, e as últimas leituras. */
  async resumo(eventoId: number) {
    await this.exigirEvento(eventoId);
    const [porArea, ultimas] = await Promise.all([
      this.prisma.$queryRaw<{ area: string; status: string; n: number }[]>`
        SELECT a.nome AS area, i.status::text AS status, COUNT(*)::int AS n
        FROM "Ingresso" i JOIN "PedidoItem" pi ON pi.id = i."pedidoItemId" JOIN "Area" a ON a.id = pi."areaId"
        WHERE i."eventoId" = ${eventoId} AND i.status <> 'CANCELADO'
        GROUP BY a.nome, i.status ORDER BY a.nome`,
      this.prisma.leituraPortaria.findMany({
        where: { eventoId },
        orderBy: { id: 'desc' },
        take: 15,
        select: {
          id: true,
          codigoLido: true,
          resultado: true,
          lidoEm: true,
          offline: true,
          usuario: { select: { nome: true } },
          ingresso: { select: { codigo: true, pedidoItem: { select: { area: { select: { nome: true } } } } } },
        },
      }),
    ]);
    const areas = new Map<string, { area: string; total: number; entradas: number }>();
    for (const l of porArea) {
      const a = areas.get(l.area) ?? { area: l.area, total: 0, entradas: 0 };
      a.total += l.n;
      if (l.status === 'UTILIZADO') a.entradas += l.n;
      areas.set(l.area, a);
    }
    const lista = [...areas.values()];
    return {
      total: lista.reduce((s, a) => s + a.total, 0),
      entradas: lista.reduce((s, a) => s + a.entradas, 0),
      areas: lista,
      ultimas,
    };
  }

  /** Consulta de um ingresso pelo código ou QR: situação, pedido e todas as leituras na portaria. */
  async consultar(conteudo: string) {
    const codigo = this.extrairCodigo(conteudo);
    if (!codigo) throw new BadRequestException('Código inválido');
    const x = await this.prisma.ingresso.findUnique({
      where: { codigo },
      include: {
        ...incluirIngresso,
        leituras: { orderBy: { id: 'desc' }, take: 50, select: { id: true, resultado: true, lidoEm: true, offline: true, usuario: { select: { nome: true } } } },
      },
    });
    if (!x) throw new NotFoundException('Ingresso não encontrado');
    const u = contexto.atual().usuario!;
    if (!u.permissoes.includes('ticket.validar') && !u.permissoes.includes('vendas.ver')) throw new ForbiddenException('Sem permissão para consultar ingressos');
    if (u.tipoUsuario === 'PRODUTOR') {
      const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId: x.eventoId, usuarioId: u.id } } });
      if (!r?.permissoes.some((f) => f === 'validacao' || f === 'vendas')) throw new NotFoundException('Ingresso não encontrado');
    }
    return { ...this.resumoIngresso(x), status: x.status, impressoes: x.impressoes, leituras: x.leituras };
  }

  /** Desfaz uma entrada registrada por engano (só equipe interna; fica no log). */
  async desfazer(ingressoId: number, motivo: string) {
    const u = contexto.atual().usuario!;
    if (u.tipoUsuario === 'PRODUTOR') throw new ForbiddenException('Só a equipe da Disk desfaz uma entrada');
    const x = await this.prisma.ingresso.findUnique({ where: { id: ingressoId }, include: { validadoPor: { select: { nome: true } } } });
    if (!x) throw new NotFoundException('Ingresso não encontrado');
    if (x.status !== 'UTILIZADO') throw new BadRequestException('Este ingresso não está marcado como utilizado');
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.ingresso.updateMany({ where: { id: ingressoId, status: 'UTILIZADO' }, data: { status: 'VALIDO', validadoEm: null, validadoPorId: null } });
      if (!r.count) throw new BadRequestException('Este ingresso não está marcado como utilizado');
      await this.auditoria.registrar({
        acao: 'DESFAZER_ENTRADA',
        entidade: 'Ingresso',
        entidadeId: ingressoId,
        antes: { status: 'UTILIZADO', validadoEm: x.validadoEm?.toISOString() ?? null, validadoPor: x.validadoPor?.nome ?? null },
        depois: { status: 'VALIDO', motivo: motivo.trim() },
        tx,
      });
    });
    return this.consultar(x.codigo);
  }

  // ---------- núcleo ----------

  private async lerSemConferir(eventoId: number, conteudo: string, opcoes: { lidoEm?: Date; offline?: boolean }) {
    const u = contexto.atual().usuario!;
    const lidoEm = opcoes.lidoEm ?? new Date();
    const codigo = this.extrairCodigo(conteudo);
    const registrar = (resultado: ResultadoLeitura, ingressoId: number | null) =>
      this.prisma.leituraPortaria.create({
        data: { eventoId, ingressoId, codigoLido: (codigo ?? conteudo.trim()).slice(0, 100), resultado, usuarioId: u.id, lidoEm, offline: !!opcoes.offline },
      });
    const resposta = (resultado: ResultadoLeitura, extra: { ingresso: ReturnType<ValidacaoService['resumoIngresso']> | null } & Record<string, unknown>) => ({
      resultado,
      mensagem: ResultadoLeituraRotulo[resultado],
      ...extra,
    });

    const x = codigo ? await this.prisma.ingresso.findUnique({ where: { codigo }, include: incluirIngresso }) : null;
    if (!x) {
      await registrar('INVALIDO', null);
      return resposta('INVALIDO', { ingresso: null });
    }
    const dados = this.resumoIngresso(x);
    const recusar = async (resultado: ResultadoLeitura, extra: Record<string, unknown> = {}) => {
      await registrar(resultado, x.id);
      return resposta(resultado, { ingresso: dados, ...extra });
    };
    if (x.eventoId !== eventoId) return recusar('OUTRO_EVENTO', { outroEvento: x.evento });
    if (x.status === 'CANCELADO') return recusar('CANCELADO');
    if (!this.pedidoLibera(x.pedidoItem.pedido)) return recusar('NAO_PAGO');
    if (x.status === 'UTILIZADO') return recusar('JA_UTILIZADO', { validadoEm: x.validadoEm, validadoPor: x.validadoPor?.nome ?? null });

    // Uso único mesmo com duas portas lendo o mesmo QR ao mesmo tempo: só uma atualização passa.
    const r = await this.prisma.ingresso.updateMany({ where: { id: x.id, status: 'VALIDO' }, data: { status: 'UTILIZADO', validadoEm: lidoEm, validadoPorId: u.id } });
    if (!r.count) {
      const atual = await this.prisma.ingresso.findUniqueOrThrow({ where: { id: x.id }, include: { validadoPor: { select: { nome: true } } } });
      if (atual.status === 'CANCELADO') return recusar('CANCELADO');
      return recusar('JA_UTILIZADO', { validadoEm: atual.validadoEm, validadoPor: atual.validadoPor?.nome ?? null });
    }
    await registrar('LIBERADO', x.id);
    return resposta('LIBERADO', { ingresso: dados, validadoEm: lidoEm });
  }

  /** QR assinado ("DI1.<código>.<assinatura>") ou só o código; assinatura errada = inválido. */
  private extrairCodigo(conteudo: string) {
    const t = conteudo.trim();
    const m = QR.exec(t);
    if (m) {
      const esperado = Buffer.from(conteudoQr(m[1], this.segredoQr));
      const recebido = Buffer.from(t);
      return esperado.length === recebido.length && timingSafeEqual(esperado, recebido) ? m[1] : null;
    }
    if (t.startsWith('DI1.')) return null;
    const codigo = t.replace(/[\s-]/g, '').toUpperCase();
    return /^[A-Z0-9]{6,20}$/.test(codigo) ? codigo : null;
  }

  /** Venda e cortesia valem pagas; tickets de promotor valem também enquanto estão com ele. */
  private pedidoLibera(p: { status: string; tipo: string }) {
    return p.status === 'PAGO' || (p.tipo === 'PROMOTOR' && p.status === 'AGUARDANDO_PAGAMENTO');
  }

  private resumoIngresso(x: {
    id: number;
    codigo: string;
    tipo: string;
    nomeTitular: string | null;
    validadoEm: Date | null;
    evento: { id: number; nome: string; dataShow: Date | null };
    validadoPor: { nome: string } | null;
    pedidoItem: {
      area: { id: number; nome: string; cor: string | null };
      modalidade: { nome: string; tipo: string };
      pedido: { id: number; codigo: string; status: string; tipo: string; destinatario: string | null; cliente: { nome: string } | null };
    };
  }) {
    return {
      id: x.id,
      codigo: x.codigo,
      tipo: x.tipo,
      titular: x.nomeTitular,
      evento: x.evento,
      area: x.pedidoItem.area,
      modalidade: x.pedidoItem.modalidade.nome,
      meia: x.pedidoItem.modalidade.tipo !== 'INTEIRA',
      pedido: x.pedidoItem.pedido,
      validadoEm: x.validadoEm,
      validadoPor: x.validadoPor?.nome ?? null,
    };
  }

  private async exigirEvento(eventoId: number) {
    const u = contexto.atual().usuario!;
    const ev = await this.prisma.evento.findUnique({ where: { id: eventoId }, select: { id: true } });
    if (!ev) throw new NotFoundException('Evento não encontrado');
    if (u.tipoUsuario !== 'PRODUTOR') return;
    const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId, usuarioId: u.id } } });
    if (!r) throw new NotFoundException('Evento não encontrado');
    if (!r.permissoes.includes('validacao')) throw new ForbiddenException('Sem permissão de validação neste evento');
  }
}
