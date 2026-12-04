import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import sanitizeHtml from 'sanitize-html';
import { erroPercentualModalidade, gerarSlug, PermissoesEventoInfo, slugValido, StatusDocumentoRotulo, type PermissaoEvento } from '@disk/shared';
import { contexto } from '../common/contexto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import { AtualizarEventoDto, CriarEventoDto, EventoModalidadeDto, EventoResponsavelDto, PesquisarEventosDto } from './eventos.dto';

const incluirDetalhe = {
  local: { select: { id: true, nome: true, cidade: true, uf: true } },
  grupo: { select: { id: true, nome: true } },
  modalidades: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }] },
  pontosVenda: { include: { pontoVenda: { select: { id: true, nome: true, tipo: true } } } },
  formasPagamento: { include: { formaPagamento: { select: { id: true, nome: true, tipo: true } } } },
  modosEntrega: { include: { modoEntrega: { select: { id: true, nome: true, tipo: true } } } },
  generos: { include: { genero: { select: { id: true, nome: true } } } },
  produtores: { include: { produtor: { select: { id: true, nomeFantasia: true, sigla: true } } } },
  responsaveis: {
    include: {
      usuario: { select: { id: true, nome: true, login: true, ativo: true } },
      produtor: { select: { id: true, nomeFantasia: true } },
    },
    orderBy: { id: 'asc' },
  },
  imagens: { orderBy: [{ tipo: 'asc' }, { ordem: 'asc' }, { id: 'asc' }] },
  documentos: { orderBy: { id: 'desc' } },
} satisfies Prisma.EventoInclude;

export type EventoDetalhe = Prisma.EventoGetPayload<{ include: typeof incluirDetalhe }>;

const CAMPOS_DATA = ['dataShow', 'aberturaCasa', 'inicioVenda', 'fimVenda', 'preVendaFim'] as const;
const LISTAS = ['modalidades', 'pontosVenda', 'formasPagamento', 'modosEntrega', 'generos', 'produtores', 'responsaveis'] as const;
const CAMPOS_MODALIDADE = ['tipo', 'percentualPreco', 'percentualMaximo', 'taxaPorDentro', 'habilitada', 'ordem'] as const;

/** HTML do editor visual: só formatação de texto e links (nada de script, estilo ou imagem externa). */
function higienizarHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h2', 'h3', 'ul', 'ol', 'li', 'a', 'blockquote', 'hr'],
    allowedAttributes: { a: ['href', 'target', 'rel'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }) },
  }).trim();
}

const dataBr = (d: Date) =>
  d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

/**
 * "Retrato" do evento para o log: campos simples + listas em texto legível
 * (ex.: pontosVenda = "SAC, Site"; "modalidade Estudante.habilitada" = true).
 */
function retrato(e: EventoDetalhe): Record<string, unknown> {
  const r: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(e)) {
    if (v === null || typeof v !== 'object' || v instanceof Date) r[k] = v;
  }
  r.local = e.local.nome;
  r.grupo = e.grupo?.nome ?? null;
  delete r.localId;
  delete r.grupoId;
  const juntar = (itens: string[]) => (itens.length ? [...itens].sort().join(', ') : null);
  const comLimite = (nome: string, limite: Date | null) => (limite ? `${nome} (até ${dataBr(limite)})` : nome);
  r.pontosVenda = juntar(e.pontosVenda.map((p) => p.pontoVenda.nome));
  r.formasPagamento = juntar(e.formasPagamento.map((f) => comLimite(f.formaPagamento.nome, f.dataLimite)));
  r.modosEntrega = juntar(e.modosEntrega.map((m) => comLimite(m.modoEntrega.nome, m.dataLimite)));
  r.generos = juntar(e.generos.map((g) => g.genero.nome));
  r.produtores = juntar(e.produtores.map((p) => `${p.produtor.nomeFantasia}${p.principal ? ' (principal)' : ''}`));
  for (const m of e.modalidades) {
    for (const c of CAMPOS_MODALIDADE) r[`modalidade ${m.nome}.${c}`] = m[c];
  }
  for (const resp of e.responsaveis) {
    const flags = resp.permissoes.map((p) => {
      const info = PermissoesEventoInfo[p as PermissaoEvento];
      return !info ? p : info.grupo === 'Evento' ? info.descricao : `${info.grupo}: ${info.descricao}`;
    });
    r[`responsavel ${resp.usuario.login}`] = `${resp.produtor.nomeFantasia}: ${flags.length ? flags.sort().join(', ') : 'sem permissões'}`;
  }
  const img = (i: EventoDetalhe['imagens'][number]) => `${i.nomeOriginal}${i.principal ? ' (principal)' : ''}`;
  r.imagensGaleria = juntarEmOrdem(e.imagens.filter((i) => i.tipo === 'GALERIA').map(img));
  r.imagensBanner = juntarEmOrdem(e.imagens.filter((i) => i.tipo === 'BANNER').map(img));
  for (const d of e.documentos) {
    r[`documento #${d.id}.nome`] = d.nome;
    r[`documento #${d.id}.comentario`] = d.comentario;
    r[`documento #${d.id}.status`] = StatusDocumentoRotulo[d.status];
  }
  return r;
}

const juntarEmOrdem = (itens: string[]) => (itens.length ? itens.join(', ') : null);

const limpar = (v: unknown) => {
  if (typeof v !== 'string') return v;
  const t = v.trim();
  return t ? t : null;
};

@Injectable()
export class EventosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async pesquisar(f: PesquisarEventosDto) {
    const where: Prisma.EventoWhereInput = { status: f.status, localId: f.localId };
    // Regra 9: o produtor só enxerga os eventos em que é responsável.
    const u = contexto.atual().usuario;
    if (u?.tipoUsuario === 'PRODUTOR') where.responsaveis = { some: { usuarioId: u.id } };
    if (f.codigo) {
      const n = Number(f.codigo) || -1;
      where.OR = [{ id: n }, { codigoLegado: n }];
    }
    if (f.nome) where.nome = { contains: f.nome.trim(), mode: 'insensitive' };
    if (f.cidade) where.local = { cidade: { contains: f.cidade.trim(), mode: 'insensitive' } };
    if (f.de || f.ate) {
      where.dataShow = {
        gte: f.de ? new Date(`${f.de.slice(0, 10)}T00:00:00-03:00`) : undefined,
        lte: f.ate ? new Date(`${f.ate.slice(0, 10)}T23:59:59.999-03:00`) : undefined,
      };
    }
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.evento.findMany({
        where,
        orderBy: [{ dataShow: 'desc' }, { id: 'desc' }],
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
        select: {
          id: true,
          codigoLegado: true,
          nome: true,
          dataShow: true,
          status: true,
          local: { select: { id: true, nome: true, cidade: true, uf: true } },
          grupo: { select: { id: true, nome: true } },
        },
      }),
      this.prisma.evento.count({ where }),
    ]);
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  /** Detalhe para a tela. O produtor só vê evento em que é responsável e não vê dados internos. */
  async ver(id: number) {
    const e = await this.buscar(id);
    const u = contexto.atual().usuario;
    if (u?.tipoUsuario !== 'PRODUTOR') return e;
    const meu = e.responsaveis.find((r) => r.usuarioId === u.id);
    if (!meu) throw new NotFoundException('Evento não encontrado');
    return { ...e, obsInternas: null, documentos: [], responsaveis: [meu] };
  }

  /** Confere se o usuário logado pode ver o evento (404 se não puder, para não revelar que existe). */
  async garantirAcesso(id: number) {
    await this.ver(id);
  }

  /** Por enquanto só a equipe interna altera eventos; o produtor age pelas permissões por evento. */
  exigirInterno() {
    if (contexto.atual().usuario?.tipoUsuario === 'PRODUTOR') {
      throw new ForbiddenException('Esta alteração é feita só pela equipe da Disk');
    }
  }

  /**
   * Ações que o produtor pode fazer se tiver a permissão por evento (ex.: editar preços).
   * Equipe interna precisa de `eventos.editar`; produtor precisa ser responsável com a permissão.
   */
  async exigirNoEvento(eventoId: number, permissao: PermissaoEvento) {
    const u = contexto.atual().usuario;
    if (u?.tipoUsuario === 'PRODUTOR') {
      const r = await this.prisma.eventoResponsavel.findUnique({ where: { eventoId_usuarioId: { eventoId, usuarioId: u.id } } });
      if (!r) throw new NotFoundException('Evento não encontrado');
      if (!r.permissoes.includes(permissao)) {
        throw new ForbiddenException(`Sem permissão neste evento: ${PermissoesEventoInfo[permissao].descricao}`);
      }
      return;
    }
    if (!u?.permissoes.includes('eventos.editar')) throw new ForbiddenException('Sem permissão: eventos.editar');
  }

  /** Grava no log a diferença entre o retrato de antes e o atual (para imagens, documentos...). */
  async registrarMudanca(tx: Prisma.TransactionClient, id: number, antes: EventoDetalhe, acao: string) {
    const depois = await this.buscar(id, tx);
    await this.auditoria.registrar({ acao, entidade: 'Evento', entidadeId: id, antes: retrato(antes), depois: retrato(depois), tx });
    return depois;
  }

  /**
   * Usuários de produtor (ativos) que podem ser responsáveis: os dos produtores ligados ao evento,
   * ou os da lista `produtores` (a tela ainda não salva).
   */
  async responsaveisDisponiveis(id: number, produtores?: number[]) {
    const e = await this.buscar(id);
    const ids = produtores ?? e.produtores.map((p) => p.produtorId);
    return this.prisma.usuario.findMany({
      where: { tipo: 'PRODUTOR', ativo: true, produtorId: { in: ids } },
      select: { id: true, nome: true, login: true, produtor: { select: { id: true, nomeFantasia: true } } },
      orderBy: { nome: 'asc' },
    });
  }

  /** "Log Produtores": o que os usuários de produtor fizeram neste evento. */
  async logProdutores(id: number, page: number, pageSize: number) {
    await this.buscar(id);
    const where: Prisma.AuditLogWhereInput = {
      entidade: 'Evento',
      entidadeId: String(id),
      usuarioId: { in: (await this.prisma.usuario.findMany({ where: { tipo: 'PRODUTOR' }, select: { id: true } })).map((u) => u.id) },
    };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { itens: itens.map((i) => ({ ...i, id: i.id.toString() })), total, page, pageSize };
  }

  async buscar(id: number, tx: Prisma.TransactionClient = this.prisma) {
    const e = await tx.evento.findUnique({ where: { id }, include: incluirDetalhe });
    if (!e) throw new NotFoundException('Evento não encontrado');
    return e;
  }

  /**
   * Cria o evento já com os padrões: todas as modalidades, pontos de venda, formas de pagamento
   * e modos de entrega ativos do catálogo (o usuário desmarca o que não vale para este evento).
   */
  async criar(dto: CriarEventoDto) {
    this.exigirInterno();
    const local = await this.prisma.local.findUnique({ where: { id: dto.localId } });
    if (!local || !local.ativo) throw new BadRequestException('Local não encontrado ou inativo');
    const nome = dto.nome.trim();
    const dataShow = new Date(dto.dataShow);
    const slug = await this.slugDisponivel(gerarSlug(nome) || 'evento', dataShow);

    const [modelos, pontos, formas, modos] = await Promise.all([
      this.prisma.modalidadeModelo.findMany({ where: { ativo: true }, orderBy: [{ ordem: 'asc' }, { nome: 'asc' }] }),
      this.prisma.pontoVenda.findMany({ where: { ativo: true }, select: { id: true } }),
      this.prisma.formaPagamento.findMany({ where: { ativo: true }, select: { id: true } }),
      this.prisma.modoEntrega.findMany({ where: { ativo: true }, select: { id: true } }),
    ]);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const criado = await tx.evento.create({
          data: {
            nome,
            slug,
            dataShow,
            localId: dto.localId,
            grupoId: dto.grupoId ?? null,
            modalidades: {
              create: modelos.map((m, i) => ({
                modalidadeModeloId: m.id,
                nome: m.nome,
                tipo: m.tipo,
                percentualPreco: m.percentualPreco,
                percentualMaximo: m.percentualMaximo,
                ordem: m.ordem || i + 1,
              })),
            },
            pontosVenda: { create: pontos.map((p) => ({ pontoVendaId: p.id })) },
            formasPagamento: { create: formas.map((f) => ({ formaPagamentoId: f.id })) },
            modosEntrega: { create: modos.map((m) => ({ modoEntregaId: m.id })) },
          },
        });
        const e = await this.buscar(criado.id, tx);
        await this.auditoria.registrar({ acao: 'CRIAR', entidade: 'Evento', entidadeId: e.id, depois: retrato(e), tx });
        return e;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async atualizar(id: number, dto: AtualizarEventoDto) {
    this.exigirInterno();
    const antes = await this.buscar(id);
    const dados = await this.prepararCampos(id, dto, antes);
    if (dto.modalidades) this.validarModalidades(dto.modalidades);
    if (dto.produtores && dto.produtores.filter((p) => p.principal).length > 1) {
      throw new BadRequestException('Marque só um produtor principal');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.evento.update({ where: { id }, data: dados });
        await this.salvarListas(tx, id, dto, antes);
        const depois = await this.buscar(id, tx);
        await this.validarParaVenda(depois, tx);
        await this.auditoria.registrar({
          acao: dto.status && dto.status !== antes.status ? `STATUS_${dto.status}` : 'ALTERAR',
          entidade: 'Evento',
          entidadeId: id,
          antes: retrato(antes),
          depois: retrato(depois),
          tx,
        });
        return depois;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  /** Campos simples: limpa textos, higieniza o HTML, converte datas e confere coerência. */
  private async prepararCampos(id: number, dto: AtualizarEventoDto, antes: EventoDetalhe) {
    const dados: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(dto)) {
      if ((LISTAS as readonly string[]).includes(k) || v === undefined) continue;
      dados[k] = limpar(v);
    }
    if (typeof dados.descricao === 'string') dados.descricao = higienizarHtml(dados.descricao) || null;
    if ('nome' in dados && !dados.nome) throw new BadRequestException('Informe o nome do evento');

    if ('slug' in dados) {
      const slug = dados.slug ? String(dados.slug).toLowerCase() : gerarSlug(String(dados.nome ?? antes.nome));
      if (!slugValido(slug)) {
        throw new BadRequestException('Nome amigável: só letras minúsculas sem acento, números e hífen (ex.: show-banda-2026)');
      }
      const dono = await this.prisma.evento.findUnique({ where: { slug }, select: { id: true } });
      if (dono && dono.id !== id) throw new ConflictException(`O nome amigável "${slug}" já é usado por outro evento`);
      dados.slug = slug;
    }

    for (const c of CAMPOS_DATA) {
      if (c in dados) dados[c] = dados[c] ? new Date(dados[c] as string) : null;
    }
    if ('dataShow' in dados && !dados.dataShow) throw new BadRequestException('Informe a data do show');

    // Coerência entre datas, considerando o que já está gravado.
    const valor = (c: (typeof CAMPOS_DATA)[number]) => (c in dados ? (dados[c] as Date | null) : antes[c]);
    const show = valor('dataShow')!;
    const abertura = valor('aberturaCasa');
    const inicio = valor('inicioVenda');
    const fim = valor('fimVenda');
    if (abertura && abertura > show) throw new BadRequestException('A abertura da casa deve ser antes do show');
    if (inicio && fim && inicio >= fim) throw new BadRequestException('O início das vendas deve ser antes do fim');
    return dados;
  }

  private validarModalidades(lista: EventoModalidadeDto[]) {
    const nomes = new Set<string>();
    for (const m of lista) {
      const chave = m.nome.trim().toLowerCase();
      if (nomes.has(chave)) throw new BadRequestException(`Modalidade repetida: ${m.nome}`);
      nomes.add(chave);
      const erro = erroPercentualModalidade(m.tipo, m.percentualPreco);
      if (erro) throw new BadRequestException(`${m.nome}: ${erro}`);
    }
  }

  /** Listas enviadas substituem as atuais (modalidades: com id atualiza, sem id cria, ausente remove). */
  private async salvarListas(tx: Prisma.TransactionClient, eventoId: number, dto: AtualizarEventoDto, antes: EventoDetalhe) {
    if (dto.modalidades) {
      const existentes = new Set(antes.modalidades.map((m) => m.id));
      const mantidas = dto.modalidades.filter((m) => m.id && existentes.has(m.id)).map((m) => m.id!);
      await tx.eventoModalidade.deleteMany({ where: { eventoId, id: { notIn: mantidas } } });
      // Nomes únicos por evento: renomeia primeiro para valores temporários (evita conflito em trocas de nome).
      for (const mid of mantidas) {
        await tx.eventoModalidade.update({ where: { id: mid }, data: { nome: `__tmp_${mid}` } });
      }
      for (const [i, m] of dto.modalidades.entries()) {
        const dados = {
          nome: m.nome.trim(),
          tipo: m.tipo,
          percentualPreco: m.percentualPreco,
          percentualMaximo: m.percentualMaximo ?? null,
          taxaPorDentro: m.taxaPorDentro ?? false,
          habilitada: m.habilitada ?? true,
          ordem: m.ordem ?? i + 1,
        };
        if (m.id && existentes.has(m.id)) await tx.eventoModalidade.update({ where: { id: m.id }, data: dados });
        else await tx.eventoModalidade.create({ data: { ...dados, eventoId, modalidadeModeloId: m.modalidadeModeloId ?? null } });
      }
    }
    if (dto.pontosVenda) {
      await tx.eventoPontoVenda.deleteMany({ where: { eventoId } });
      await tx.eventoPontoVenda.createMany({ data: [...new Set(dto.pontosVenda)].map((pontoVendaId) => ({ eventoId, pontoVendaId })) });
    }
    if (dto.formasPagamento) {
      await tx.eventoFormaPagamento.deleteMany({ where: { eventoId } });
      await tx.eventoFormaPagamento.createMany({
        data: dto.formasPagamento.map((f) => ({ eventoId, formaPagamentoId: f.id, dataLimite: f.dataLimite ? new Date(f.dataLimite) : null })),
      });
    }
    if (dto.modosEntrega) {
      await tx.eventoModoEntrega.deleteMany({ where: { eventoId } });
      await tx.eventoModoEntrega.createMany({
        data: dto.modosEntrega.map((m) => ({ eventoId, modoEntregaId: m.id, dataLimite: m.dataLimite ? new Date(m.dataLimite) : null })),
      });
    }
    if (dto.generos) {
      await tx.eventoGenero.deleteMany({ where: { eventoId } });
      await tx.eventoGenero.createMany({ data: [...new Set(dto.generos)].map((generoId) => ({ eventoId, generoId })) });
    }
    if (dto.produtores) {
      await tx.eventoProdutor.deleteMany({ where: { eventoId } });
      // Sem principal marcado, o primeiro da lista vira o principal.
      const temPrincipal = dto.produtores.some((p) => p.principal);
      await tx.eventoProdutor.createMany({
        data: dto.produtores.map((p, i) => ({ eventoId, produtorId: p.id, principal: temPrincipal ? !!p.principal : i === 0 })),
      });
    }
    const produtoresFinais = dto.produtores ? dto.produtores.map((p) => p.id) : antes.produtores.map((p) => p.produtorId);
    if (dto.responsaveis) {
      await this.salvarResponsaveis(tx, eventoId, dto.responsaveis, produtoresFinais);
    } else if (dto.produtores) {
      // Produtor saiu do evento: os usuários dele deixam de ser responsáveis.
      await tx.eventoResponsavel.deleteMany({ where: { eventoId, produtorId: { notIn: produtoresFinais } } });
    }
  }

  private async salvarResponsaveis(
    tx: Prisma.TransactionClient,
    eventoId: number,
    lista: EventoResponsavelDto[],
    produtores: number[],
  ) {
    const ids = lista.map((r) => r.usuarioId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Responsável repetido');
    const usuarios = await tx.usuario.findMany({ where: { id: { in: ids } } });
    for (const r of lista) {
      const u = usuarios.find((x) => x.id === r.usuarioId);
      if (!u || u.tipo !== 'PRODUTOR' || !u.produtorId) {
        throw new BadRequestException('Responsável precisa ser um usuário do tipo Produtor');
      }
      if (!u.ativo) throw new BadRequestException(`O usuário ${u.login} está inativo`);
      if (!produtores.includes(u.produtorId)) {
        throw new BadRequestException(`O produtor do usuário ${u.login} não está ligado a este evento`);
      }
    }
    await tx.eventoResponsavel.deleteMany({ where: { eventoId } });
    await tx.eventoResponsavel.createMany({
      data: lista.map((r) => ({
        eventoId,
        usuarioId: r.usuarioId,
        produtorId: usuarios.find((x) => x.id === r.usuarioId)!.produtorId!,
        permissoes: [...new Set(r.permissoes)],
      })),
    });
  }

  /** Evento à venda precisa ter o mínimo para vender. Vale também ao editar um evento que já está à venda. */
  private async validarParaVenda(e: EventoDetalhe, tx: Prisma.TransactionClient) {
    if (e.status !== 'PARA_VENDA') return;
    const faltas: string[] = [];
    // Área vendável: sem subáreas, com quantidade e pelo menos um preço.
    const vendavel = await tx.area.count({
      where: { eventoId: e.id, filhas: { none: {} }, quantidadeInicial: { gt: 0 }, precos: { some: {} } },
    });
    if (!vendavel) faltas.push('uma área com quantidade e preço (aba Estrutura)');
    if (!e.inicioVenda) faltas.push('início das vendas');
    if (!e.modalidades.some((m) => m.habilitada)) faltas.push('uma modalidade habilitada');
    if (!e.pontosVenda.length) faltas.push('um ponto de venda');
    if (!e.formasPagamento.length) faltas.push('uma forma de pagamento');
    if (!e.modosEntrega.length) faltas.push('um modo de entrega');
    if (faltas.length) throw new BadRequestException(`Para colocar à venda, informe: ${faltas.join(', ')}`);
  }

  /** Mesmo nome em outra data (outra sessão) ganha a data no endereço; depois, um número. */
  private async slugDisponivel(base: string, data: Date) {
    const dia = data.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const candidatos = [base, `${base}-${dia}`.slice(0, 80)];
    for (let i = 2; i < 100; i++) candidatos.push(`${base}-${dia}-${i}`.slice(0, 80));
    for (const c of candidatos) {
      if (!(await this.prisma.evento.findUnique({ where: { slug: c }, select: { id: true } }))) return c;
    }
    throw new ConflictException('Não consegui gerar um nome amigável livre para este evento');
  }

  private traduzirErro(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return new ConflictException('Já existe um registro com estes dados (nome amigável ou modalidade repetida)');
      if (e.code === 'P2003') return new BadRequestException('Item relacionado não encontrado (local, grupo, ponto de venda, forma de pagamento...)');
    }
    return e;
  }
}
