import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { calcularPreco, descreverTaxa, formatarDinheiro, type Taxa } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import { EventosService } from '../eventos/eventos.service';
import { AtualizarAreaDto, CriarAreaDto, ItemVendaRapidaDto, PrecoDto, TaxaDto } from './estrutura.dto';

const MAX_NIVEIS = 3;

const incluirArea = {
  precos: { select: { eventoModalidadeId: true, valor: true } },
  taxas: { select: { pontoVendaId: true, tipo: true, valor: true, comissao: true } },
  _count: { select: { filhas: true } },
} satisfies Prisma.AreaInclude;

type Estrutura = Awaited<ReturnType<EstruturaService['carregar']>>;
type AreaCarregada = Estrutura['areas'][number];

/** Aba Estrutura: árvore de áreas, preços por modalidade, taxas por ponto de venda e venda rápida. */
@Injectable()
export class EstruturaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async carregar(eventoId: number, tx: Prisma.TransactionClient = this.prisma) {
    const evento = await tx.evento.findUnique({
      where: { id: eventoId },
      select: {
        id: true,
        formaVenda: true,
        modalidades: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }], select: { id: true, nome: true, tipo: true, percentualPreco: true, taxaPorDentro: true, habilitada: true } },
        pontosVenda: { select: { pontoVenda: { select: { id: true, nome: true, tipo: true } } } },
        areas: { orderBy: [{ ordem: 'asc' }, { id: 'asc' }], include: incluirArea },
        vendaRapida: { orderBy: { ordem: 'asc' }, select: { id: true, areaId: true, eventoModalidadeId: true, ordem: true } },
      },
    });
    if (!evento) throw new NotFoundException('Evento não encontrado');
    const { areas, pontosVenda, ...resto } = evento;
    return {
      ...resto,
      pontosVenda: pontosVenda.map((p) => p.pontoVenda).sort((a, b) => a.nome.localeCompare(b.nome)),
      areas: areas.map(({ _count, ...a }) => ({ ...a, folha: _count.filhas === 0 })),
    };
  }

  /** Estrutura para a tela, com totais das áreas de cima (soma das subáreas). */
  async ver(eventoId: number) {
    await this.eventos.garantirAcesso(eventoId);
    const e = await this.carregar(eventoId);
    const totais = new Map<number, { inicial: number; disponivel: number }>();
    const somar = (id: number): { inicial: number; disponivel: number } => {
      const a = e.areas.find((x) => x.id === id)!;
      if (a.folha) return { inicial: a.quantidadeInicial, disponivel: a.quantidadeDisponivel };
      const t = e.areas.filter((x) => x.paiId === id).map((f) => somar(f.id)).reduce((s, v) => ({ inicial: s.inicial + v.inicial, disponivel: s.disponivel + v.disponivel }), { inicial: 0, disponivel: 0 });
      totais.set(id, t);
      return t;
    };
    const geral = e.areas.filter((a) => !a.paiId).map((a) => somar(a.id)).reduce((s, v) => ({ inicial: s.inicial + v.inicial, disponivel: s.disponivel + v.disponivel }), { inicial: 0, disponivel: 0 });
    return {
      ...e,
      areas: e.areas.map((a) => ({ ...a, total: a.folha ? { inicial: a.quantidadeInicial, disponivel: a.quantidadeDisponivel } : totais.get(a.id) })),
      total: geral,
    };
  }

  async criarArea(eventoId: number, dto: CriarAreaDto) {
    await this.eventos.exigirNoEvento(eventoId, 'editar-areas');
    const antes = await this.carregar(eventoId);
    const nome = dto.nome.trim();
    if (!nome) throw new BadRequestException('Informe o nome da área');
    if (dto.paiId) this.validarNovoPai(antes, null, dto.paiId);
    const irmas = antes.areas.filter((a) => (a.paiId ?? null) === (dto.paiId ?? null));
    const qtd = dto.quantidadeInicial ?? 0;
    return this.prisma.$transaction(async (tx) => {
      await tx.area.create({
        data: {
          eventoId,
          paiId: dto.paiId ?? null,
          nome,
          descricao: dto.descricao?.trim() || null,
          cor: dto.cor?.toLowerCase() || null,
          bloqueada: dto.bloqueada ?? false,
          nominal: dto.nominal ?? false,
          quantidadeInicial: qtd,
          quantidadeDisponivel: qtd,
          ordem: Math.max(0, ...irmas.map((a) => a.ordem)) + 1,
        },
      });
      return this.registrar(tx, eventoId, antes, 'AREA_CRIAR');
    });
  }

  async atualizarArea(eventoId: number, areaId: number, dto: AtualizarAreaDto) {
    const camposArea = ['nome', 'paiId', 'quantidadeInicial', 'descricao', 'cor', 'bloqueada', 'nominal'] as const;
    if (camposArea.some((c) => dto[c] !== undefined)) await this.eventos.exigirNoEvento(eventoId, 'editar-areas');
    if (dto.precos) await this.eventos.exigirNoEvento(eventoId, 'editar-precos');
    if (dto.taxas) {
      // Taxa e comissão são receita da Disk: só a equipe interna altera.
      this.eventos.exigirInterno();
      await this.eventos.exigirNoEvento(eventoId, 'editar-precos');
    }
    const antes = await this.carregar(eventoId);
    const area = this.area(antes, areaId);

    const dados: Prisma.AreaUncheckedUpdateInput = {};
    if (dto.nome !== undefined) {
      if (!dto.nome.trim()) throw new BadRequestException('Informe o nome da área');
      dados.nome = dto.nome.trim();
    }
    if (dto.descricao !== undefined) dados.descricao = dto.descricao?.trim() || null;
    if (dto.cor !== undefined) dados.cor = dto.cor?.toLowerCase() || null;
    if (dto.bloqueada !== undefined) dados.bloqueada = dto.bloqueada;
    if (dto.nominal !== undefined) dados.nominal = dto.nominal;
    if (dto.paiId !== undefined && dto.paiId !== area.paiId) {
      if (dto.paiId !== null) this.validarNovoPai(antes, area, dto.paiId);
      dados.paiId = dto.paiId;
      dados.ordem = Math.max(0, ...antes.areas.filter((a) => a.paiId === dto.paiId).map((a) => a.ordem)) + 1;
    }
    if (dto.quantidadeInicial !== undefined && dto.quantidadeInicial !== area.quantidadeInicial) {
      if (!area.folha) throw new BadRequestException('A quantidade fica nas subáreas; esta área só soma as de baixo');
      // A diferença vale também para o disponível; não pode ficar abaixo do que já foi vendido/reservado.
      const disponivel = area.quantidadeDisponivel + (dto.quantidadeInicial - area.quantidadeInicial);
      if (disponivel < 0) {
        throw new BadRequestException(`Já saíram ${area.quantidadeInicial - area.quantidadeDisponivel} ingressos desta área; a quantidade não pode ser menor`);
      }
      dados.quantidadeInicial = dto.quantidadeInicial;
      dados.quantidadeDisponivel = disponivel;
    }
    if (dto.precos) this.validarPrecos(antes, area, dto.precos);
    if (dto.taxas) this.validarTaxas(antes, dto.taxas);

    return this.prisma.$transaction(async (tx) => {
      await tx.area.update({ where: { id: areaId }, data: dados });
      if (dto.precos) {
        await tx.areaPreco.deleteMany({ where: { areaId } });
        await tx.areaPreco.createMany({ data: dto.precos.map((p) => ({ areaId, eventoModalidadeId: p.modalidadeId, valor: p.valor })) });
      }
      if (dto.taxas) {
        await tx.areaTaxa.deleteMany({ where: { areaId } });
        await tx.areaTaxa.createMany({ data: dto.taxas.map((t) => ({ areaId, ...t })) });
      }
      return this.registrar(tx, eventoId, antes, 'ALTERAR');
    });
  }

  /** Nova ordem das áreas de um mesmo nível (todas as irmãs). */
  async ordenar(eventoId: number, ids: number[]) {
    await this.eventos.exigirNoEvento(eventoId, 'editar-areas');
    const antes = await this.carregar(eventoId);
    const areas = ids.map((id) => this.area(antes, id));
    const pai = areas[0]?.paiId ?? null;
    const irmas = antes.areas.filter((a) => (a.paiId ?? null) === pai);
    if (!areas.length || areas.some((a) => (a.paiId ?? null) !== pai) || new Set(ids).size !== irmas.length || ids.length !== irmas.length) {
      throw new BadRequestException('Envie todas as áreas do mesmo nível, na nova ordem');
    }
    return this.prisma.$transaction(async (tx) => {
      for (const [i, id] of ids.entries()) await tx.area.update({ where: { id }, data: { ordem: i + 1 } });
      return this.registrar(tx, eventoId, antes, 'ALTERAR');
    });
  }

  async removerArea(eventoId: number, areaId: number) {
    await this.eventos.exigirNoEvento(eventoId, 'editar-areas');
    const antes = await this.carregar(eventoId);
    const area = this.area(antes, areaId);
    if (!area.folha) throw new BadRequestException('Remova ou mova as subáreas antes');
    // Quando houver vendas (fase 6), área com ingresso vendido não poderá ser removida: só bloqueada.
    if (area.quantidadeDisponivel !== area.quantidadeInicial) {
      throw new BadRequestException('Esta área já tem ingressos vendidos: bloqueie em vez de remover');
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.area.delete({ where: { id: areaId } });
      return this.registrar(tx, eventoId, antes, 'AREA_REMOVER');
    });
  }

  /** Botões de venda rápida da bilheteria, na ordem enviada. */
  async salvarVendaRapida(eventoId: number, itens: ItemVendaRapidaDto[]) {
    this.eventos.exigirInterno();
    await this.eventos.exigirNoEvento(eventoId, 'editar-areas');
    const antes = await this.carregar(eventoId);
    const vistos = new Set<string>();
    for (const i of itens) {
      const area = this.area(antes, i.areaId);
      const mod = antes.modalidades.find((m) => m.id === i.modalidadeId);
      if (!mod) throw new BadRequestException('Modalidade não encontrada neste evento');
      if (!area.folha) throw new BadRequestException(`"${area.nome}" tem subáreas: escolha uma delas`);
      if (!area.precos.some((p) => p.eventoModalidadeId === mod.id)) {
        throw new BadRequestException(`"${area.nome}" não tem preço para ${mod.nome}`);
      }
      const chave = `${i.areaId}-${i.modalidadeId}`;
      if (vistos.has(chave)) throw new BadRequestException(`Botão repetido: ${area.nome} · ${mod.nome}`);
      vistos.add(chave);
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.eventoVendaRapida.deleteMany({ where: { eventoId } });
      await tx.eventoVendaRapida.createMany({
        data: itens.map((i, ordem) => ({ eventoId, areaId: i.areaId, eventoModalidadeId: i.modalidadeId, ordem: ordem + 1 })),
      });
      return this.registrar(tx, eventoId, antes, 'ALTERAR');
    });
  }

  /**
   * Tabela de preços de um ponto de venda: cada área vendável × modalidade com preço,
   * já com taxa (herdada da área de cima quando a área não tem a própria), total e comissão.
   */
  async tabelaPrecos(eventoId: number, pontoVendaId: number) {
    await this.eventos.garantirAcesso(eventoId);
    const e = await this.carregar(eventoId);
    const ponto = e.pontosVenda.find((p) => p.id === pontoVendaId);
    if (!ponto) throw new BadRequestException('Este ponto de venda não está ligado ao evento');
    const linhas = [];
    for (const area of e.areas.filter((a) => a.folha)) {
      const taxa = this.taxaEfetiva(e, area, pontoVendaId);
      for (const m of e.modalidades) {
        const p = area.precos.find((x) => x.eventoModalidadeId === m.id);
        if (!p) continue;
        linhas.push({
          areaId: area.id,
          area: this.caminho(e, area),
          modalidadeId: m.id,
          modalidade: m.nome,
          vendavel: m.habilitada && !this.bloqueadaNaArvore(e, area),
          taxaPorDentro: m.taxaPorDentro,
          taxaDe: taxa?.origem ?? null,
          ...calcularPreco(p.valor, taxa?.taxa, m.taxaPorDentro),
        });
      }
    }
    return { pontoVenda: ponto, linhas };
  }

  // ---------- regras ----------

  private area(e: Estrutura, id: number) {
    const a = e.areas.find((x) => x.id === id);
    if (!a) throw new NotFoundException('Área não encontrada neste evento');
    return a;
  }

  private nivel(e: Estrutura, id: number | null): number {
    let n = 0;
    for (let a = id ? this.area(e, id) : null; a; a = a.paiId ? this.area(e, a.paiId) : null) n++;
    return n;
  }

  private altura(e: Estrutura, id: number): number {
    const filhas = e.areas.filter((a) => a.paiId === id);
    return 1 + Math.max(0, ...filhas.map((f) => this.altura(e, f.id)));
  }

  private validarNovoPai(e: Estrutura, area: AreaCarregada | null, paiId: number) {
    const pai = this.area(e, paiId);
    if (area) {
      for (let a: AreaCarregada | null = pai; a; a = a.paiId ? this.area(e, a.paiId) : null) {
        if (a.id === area.id) throw new BadRequestException('Uma área não pode ficar dentro dela mesma');
      }
    }
    if (this.nivel(e, paiId) + (area ? this.altura(e, area.id) : 1) > MAX_NIVEIS) {
      throw new BadRequestException(`A estrutura tem no máximo ${MAX_NIVEIS} níveis (setor > subárea > lote)`);
    }
    // A área de cima passa a só somar as de baixo: não pode ter quantidade nem preço próprios.
    const jaTemFilhas = e.areas.some((a) => a.paiId === paiId && a.id !== area?.id);
    if (!jaTemFilhas && (pai.quantidadeInicial > 0 || pai.precos.length)) {
      throw new BadRequestException(`"${pai.nome}" tem quantidade ou preços. Zere e tire os preços antes de criar subáreas nela`);
    }
  }

  private validarPrecos(e: Estrutura, area: AreaCarregada, precos: PrecoDto[]) {
    if (!area.folha && precos.length) throw new BadRequestException('Os preços ficam nas subáreas');
    const ids = new Set<number>();
    for (const p of precos) {
      const m = e.modalidades.find((x) => x.id === p.modalidadeId);
      if (!m) throw new BadRequestException('Modalidade não encontrada neste evento');
      if (ids.has(p.modalidadeId)) throw new BadRequestException(`Preço repetido para ${m.nome}`);
      ids.add(p.modalidadeId);
    }
  }

  private validarTaxas(e: Estrutura, taxas: TaxaDto[]) {
    const ids = new Set<number>();
    for (const t of taxas) {
      const p = e.pontosVenda.find((x) => x.id === t.pontoVendaId);
      if (!p) throw new BadRequestException('Ponto de venda não ligado a este evento');
      if (ids.has(t.pontoVendaId)) throw new BadRequestException(`Taxa repetida para ${p.nome}`);
      if (t.tipo === 'PERCENTUAL' && t.valor > 10000) throw new BadRequestException('Taxa percentual até 100%');
      ids.add(t.pontoVendaId);
    }
  }

  /** Taxa da própria área ou da mais próxima acima dela. */
  taxaEfetiva(e: Estrutura, area: AreaCarregada, pontoVendaId: number): { taxa: Taxa; origem: string } | null {
    for (let a: AreaCarregada | null = area; a; a = a.paiId ? this.area(e, a.paiId) : null) {
      const t = a.taxas.find((x) => x.pontoVendaId === pontoVendaId);
      if (t) return { taxa: t, origem: a.nome };
    }
    return null;
  }

  bloqueadaNaArvore(e: Estrutura, area: AreaCarregada) {
    for (let a: AreaCarregada | null = area; a; a = a.paiId ? this.area(e, a.paiId) : null) if (a.bloqueada) return true;
    return false;
  }

  caminho(e: Estrutura, area: AreaCarregada) {
    const nomes: string[] = [];
    for (let a: AreaCarregada | null = area; a; a = a.paiId ? this.area(e, a.paiId) : null) nomes.unshift(a.nome);
    return nomes.join(' > ');
  }

  /** Log legível: "area #12.preco Estudante" = "R$ 25,00"; venda rápida como lista. */
  private retrato(e: Estrutura) {
    const r: Record<string, unknown> = {};
    const nomePonto = (id: number) => e.pontosVenda.find((p) => p.id === id)?.nome ?? `ponto ${id}`;
    for (const a of e.areas) {
      const k = `area #${a.id}`;
      r[`${k}.nome`] = a.nome;
      r[`${k}.pai`] = a.paiId ? this.area(e, a.paiId).nome : null;
      r[`${k}.descricao`] = a.descricao;
      r[`${k}.cor`] = a.cor;
      r[`${k}.quantidadeInicial`] = a.folha ? a.quantidadeInicial : null;
      r[`${k}.bloqueada`] = a.bloqueada;
      r[`${k}.nominal`] = a.nominal;
      for (const p of a.precos) {
        const m = e.modalidades.find((x) => x.id === p.eventoModalidadeId);
        r[`${k}.preco ${m?.nome ?? p.eventoModalidadeId}`] = formatarDinheiro(p.valor);
      }
      for (const t of a.taxas) r[`${k}.taxa ${nomePonto(t.pontoVendaId)}`] = descreverTaxa(t);
    }
    const nomeArea = (id: number) => e.areas.find((a) => a.id === id)?.nome ?? `área ${id}`;
    const nomeMod = (id: number) => e.modalidades.find((m) => m.id === id)?.nome ?? `modalidade ${id}`;
    r.vendaRapida = e.vendaRapida.length ? e.vendaRapida.map((v) => `${nomeArea(v.areaId)} · ${nomeMod(v.eventoModalidadeId)}`).join(', ') : null;
    return r;
  }

  /**
   * Evento esgotado que voltou a ter ingresso (quantidade aumentada, área nova, cancelamento)
   * volta sozinho para "Para venda".
   */
  async reabrirSeEsgotado(tx: Prisma.TransactionClient, eventoId: number) {
    const ev = await tx.evento.findUnique({ where: { id: eventoId }, select: { status: true } });
    if (ev?.status !== 'ESGOTADO') return;
    const temEstoque = await tx.area.count({ where: { eventoId, filhas: { none: {} }, quantidadeDisponivel: { gt: 0 } } });
    if (!temEstoque) return;
    await tx.evento.update({ where: { id: eventoId }, data: { status: 'PARA_VENDA' } });
    await this.auditoria.registrar({ acao: 'STATUS_PARA_VENDA', entidade: 'Evento', entidadeId: eventoId, antes: { status: 'ESGOTADO' }, depois: { status: 'PARA_VENDA' }, tx });
  }

  private async registrar(tx: Prisma.TransactionClient, eventoId: number, antes: Estrutura, acao: string) {
    await this.reabrirSeEsgotado(tx, eventoId);
    const depois = await this.carregar(eventoId, tx);
    const ra = this.retrato(antes);
    const rd = this.retrato(depois);
    // Campos que somem (área removida, preço retirado) aparecem como "→ vazio".
    for (const k of Object.keys(ra)) if (!(k in rd)) rd[k] = null;
    await this.auditoria.registrar({ acao, entidade: 'Evento', entidadeId: eventoId, antes: ra, depois: rd, tx });
    return depois;
  }
}
