import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { calcularPreco } from '@disk/shared';
import { EstruturaService } from '../estrutura/estrutura.service';
import { PrismaService } from '../prisma/prisma.service';
import type { PesquisarVitrineDto } from './loja.dto';

/** Abaixo disso o site mostra "últimos ingressos" (sem revelar o número exato). */
const ULTIMOS = 10;
const url = (chave: string) => `/api/arquivos/${chave}`;

/** O que o site público enxerga: eventos à venda pelo ponto ONLINE, com preços desse ponto. */
@Injectable()
export class VitrineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly estrutura: EstruturaService,
  ) {}

  async pontoSite() {
    const p = await this.prisma.pontoVenda.findFirst({ where: { tipo: 'ONLINE', ativo: true }, orderBy: { id: 'asc' } });
    if (!p) throw new BadRequestException('A loja virtual está fechada (nenhum ponto de venda do tipo Site ativo)');
    return p;
  }

  async eventos(f: PesquisarVitrineDto) {
    const site = await this.pontoSite();
    const where: Prisma.EventoWhereInput = {
      status: { in: ['PARA_VENDA', 'ESGOTADO'] },
      acessoSomentePorLink: false,
      dataShow: { gte: new Date() },
      pontosVenda: { some: { pontoVendaId: site.id } },
      ...(f.busca?.trim() ? { nome: { contains: f.busca.trim(), mode: 'insensitive' as const } } : {}),
      ...(f.cidade?.trim() ? { local: { cidade: { equals: f.cidade.trim(), mode: 'insensitive' as const } } } : {}),
      ...(f.generoId ? { generos: { some: { generoId: f.generoId } } } : {}),
    };
    const lista = await this.prisma.evento.findMany({
      where,
      orderBy: { dataShow: 'asc' },
      take: 60,
      select: {
        id: true, slug: true, nome: true, dataShow: true, status: true, classificacaoEtaria: true,
        local: { select: { nome: true, cidade: true, uf: true } },
        imagens: { where: { tipo: 'GALERIA', principal: true }, select: { chave: true, largura: true, altura: true }, take: 1 },
        generos: { select: { genero: { select: { id: true, nome: true } } } },
      },
    });
    const itens = [];
    for (const e of lista) {
      const est = await this.estrutura.carregar(e.id);
      const precos = this.linhas(est, site.id).map((l) => l.total);
      itens.push({
        ...e,
        imagem: e.imagens[0] ? { ...e.imagens[0], url: url(e.imagens[0].chave) } : null,
        imagens: undefined,
        generos: e.generos.map((g) => g.genero),
        aPartirDe: precos.length ? Math.min(...precos) : null,
      });
    }
    const cidades = await this.prisma.local.findMany({
      where: { eventos: { some: { ...where, local: undefined } } },
      distinct: ['cidade', 'uf'],
      select: { cidade: true, uf: true },
      orderBy: { cidade: 'asc' },
    });
    const generos = await this.prisma.genero.findMany({
      where: { eventos: { some: { evento: { ...where, generos: undefined } } } },
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    });
    return { itens, cidades, generos };
  }

  /** Página do evento (também os "somente por link", já que quem tem o link pode comprar). */
  async evento(slug: string) {
    const site = await this.pontoSite();
    const e = await this.prisma.evento.findUnique({
      where: { slug },
      include: {
        local: { select: { nome: true, rua: true, numero: true, bairro: true, cidade: true, uf: true, cep: true } },
        imagens: { orderBy: [{ principal: 'desc' }, { ordem: 'asc' }] },
        generos: { select: { genero: { select: { id: true, nome: true } } } },
        pontosVenda: { select: { pontoVendaId: true } },
        formasPagamento: { include: { formaPagamento: true } },
        modosEntrega: { include: { modoEntrega: true } },
      },
    });
    if (!e || !['PARA_VENDA', 'ESGOTADO', 'ENCERRADO'].includes(e.status) || !e.pontosVenda.some((p) => p.pontoVendaId === site.id)) {
      throw new NotFoundException('Evento não encontrado');
    }
    const hoje = new Date();
    const est = await this.estrutura.carregar(e.id);
    let vendas: { abertas: boolean; mensagem: string | null };
    if (e.status === 'ESGOTADO') vendas = { abertas: false, mensagem: 'Ingressos esgotados' };
    else if (e.status === 'ENCERRADO' || (e.fimVenda && e.fimVenda < hoje)) vendas = { abertas: false, mensagem: 'Vendas encerradas' };
    else if (!e.inicioVenda || e.inicioVenda > hoje) {
      vendas = { abertas: false, mensagem: e.inicioVenda ? `Vendas a partir de ${e.inicioVenda.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : 'Vendas em breve' };
    } else vendas = { abertas: true, mensagem: null };

    return {
      id: e.id,
      slug: e.slug,
      nome: e.nome,
      status: e.status,
      dataShow: e.dataShow,
      aberturaCasa: e.aberturaCasa,
      classificacaoEtaria: e.classificacaoEtaria,
      descricao: e.descricao,
      avisoVenda: e.avisoVenda,
      politicaEntrega: e.politicaEntrega,
      videoUrl: e.videoUrl,
      maxPorPedido: e.maxPorPedido,
      local: e.local,
      generos: e.generos.map((g) => g.genero),
      imagens: e.imagens.filter((i) => i.tipo === 'GALERIA').map((i) => ({ url: url(i.chave), largura: i.largura, altura: i.altura, principal: i.principal })),
      banners: e.imagens.filter((i) => i.tipo === 'BANNER').map((i) => ({ url: url(i.chave), largura: i.largura, altura: i.altura })),
      vendas,
      linhas: vendas.abertas ? this.linhas(est, site.id) : [],
      formasPagamento: e.formasPagamento
        .filter((f) => f.formaPagamento.ativo && ['PIX', 'CREDITO'].includes(f.formaPagamento.tipo) && (!f.dataLimite || f.dataLimite >= hoje))
        .map((f) => ({ id: f.formaPagamento.id, nome: f.formaPagamento.nome, tipo: f.formaPagamento.tipo })),
      modosEntrega: e.modosEntrega
        .filter((m) => m.modoEntrega.ativo && !m.modoEntrega.exigeEndereco && (!m.dataLimite || m.dataLimite >= hoje))
        .map((m) => ({ id: m.modoEntrega.id, nome: m.modoEntrega.nome, tipo: m.modoEntrega.tipo, instrucoes: m.modoEntrega.instrucoes })),
    };
  }

  /** Linhas de preço do site (área folha × modalidade habilitada com preço), sem o estoque exato. */
  linhas(est: Awaited<ReturnType<EstruturaService['carregar']>>, pontoVendaId: number) {
    const linhas = [];
    for (const area of est.areas.filter((a) => a.folha)) {
      if (this.estrutura.bloqueadaNaArvore(est, area)) continue;
      const taxa = this.estrutura.taxaEfetiva(est, area, pontoVendaId);
      for (const m of est.modalidades) {
        const p = area.precos.find((x) => x.eventoModalidadeId === m.id);
        if (!p || !m.habilitada) continue;
        const valores = calcularPreco(p.valor, taxa?.taxa, m.taxaPorDentro);
        linhas.push({
          areaId: area.id,
          area: this.estrutura.caminho(est, area),
          descricao: area.descricao,
          cor: area.cor,
          nominal: area.nominal,
          modalidadeId: m.id,
          modalidade: m.nome,
          tipoModalidade: m.tipo,
          preco: valores.preco,
          taxa: valores.taxa,
          total: valores.total,
          disponibilidade: area.quantidadeDisponivel === 0 ? 'ESGOTADO' : area.quantidadeDisponivel <= ULTIMOS ? 'ULTIMOS' : 'DISPONIVEL',
        });
      }
    }
    return linhas;
  }
}
