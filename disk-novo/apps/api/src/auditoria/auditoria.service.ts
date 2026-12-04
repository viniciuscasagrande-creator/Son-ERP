import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { contexto } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';

// Campos que nunca vão para o log (sensíveis ou ruído).
const IGNORAR = new Set(['id', 'senhaHash', 'versaoToken', 'atualizadoEm', 'criadoEm', 'ultimoAcesso']);

type Registro = Record<string, unknown>;

interface NovoLog {
  acao: string;
  entidade: string;
  entidadeId: string | number;
  /** Estado antes da alteração (omitir na criação). */
  antes?: Registro | null;
  /** Estado depois da alteração (omitir na exclusão/ações sem dados). */
  depois?: Registro | null;
  /** Por padrão vem do usuário logado na requisição. */
  usuario?: { id: number; nome: string };
  /** Passe o client da transação para gravar o log junto com a alteração. */
  tx?: Prisma.TransactionClient;
}

function texto(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function camposSimples(r?: Registro | null): Registro {
  const saida: Registro = {};
  for (const [k, v] of Object.entries(r ?? {})) {
    if (IGNORAR.has(k)) continue;
    // Relações carregadas (objetos ou listas de objetos) são auditadas pela própria entidade.
    // Listas simples (ex.: permissões do perfil) entram.
    if (Array.isArray(v)) {
      if (v.some((x) => x !== null && typeof x === 'object')) continue;
    } else if (v && typeof v === 'object' && !(v instanceof Date)) {
      continue;
    }
    saida[k] = v;
  }
  return saida;
}

@Injectable()
export class AuditoriaService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Grava uma linha por campo alterado (valor antes → depois).
   * Na criação grava uma linha por campo preenchido; sem antes/depois grava só a ação.
   */
  async registrar(log: NovoLog) {
    const ctx = contexto.atual();
    const usuario = log.usuario ?? ctx.usuario;
    const base = {
      usuarioId: usuario?.id ?? null,
      usuarioNome: usuario?.nome ?? null,
      acao: log.acao,
      entidade: log.entidade,
      entidadeId: String(log.entidadeId),
      ip: ctx.ip ?? null,
    };

    const antes = camposSimples(log.antes);
    const depois = camposSimples(log.depois);
    const campos = new Set([...Object.keys(antes), ...Object.keys(depois)]);
    const linhas: Prisma.AuditLogCreateManyInput[] = [];
    for (const campo of campos) {
      const a = texto(antes[campo]);
      const d = texto(depois[campo]);
      if (a === d || (log.depois && !(campo in depois))) continue;
      if (!log.antes && (d === null || d === '[]')) continue; // criação: só campos preenchidos
      linhas.push({ ...base, campo, valorAntes: a, valorDepois: d });
    }
    if (!linhas.length) linhas.push(base);

    await (log.tx ?? this.prisma).auditLog.createMany({ data: linhas });
  }

  async pesquisar(f: {
    entidade?: string;
    entidadeId?: string;
    usuarioId?: number;
    page: number;
    pageSize: number;
  }) {
    const where: Prisma.AuditLogWhereInput = {
      entidade: f.entidade,
      entidadeId: f.entidadeId,
      usuarioId: f.usuarioId,
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    // BigInt não vira JSON sozinho.
    return {
      itens: itens.map((i) => ({ ...i, id: i.id.toString() })),
      total,
      page: f.page,
      pageSize: f.pageSize,
    };
  }
}
