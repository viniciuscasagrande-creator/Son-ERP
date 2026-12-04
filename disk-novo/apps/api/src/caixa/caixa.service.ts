import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatarDinheiro } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { contexto, UsuarioReq } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';
import { AbrirCaixaDto, FecharCaixaDto, MovimentoDto, PesquisarCaixasDto } from './caixa.dto';

const incluir = {
  usuario: { select: { id: true, nome: true, login: true } },
  pontoVenda: { select: { id: true, nome: true, tipo: true } },
} satisfies Prisma.CaixaInclude;

/** Caixa do operador: abertura com troco, vendas, sangria, suprimento e fechamento com conferência. */
@Injectable()
export class CaixaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private usuario(): UsuarioReq {
    return contexto.atual().usuario!;
  }

  /** Caixa aberto do usuário logado (ou null). */
  async atual() {
    const c = await this.prisma.caixa.findFirst({ where: { usuarioId: this.usuario().id, status: 'ABERTO' }, include: incluir });
    return c ? { ...c, resumo: await this.resumo(c.id) } : null;
  }

  /** Usado pela bilheteria: exige caixa aberto. */
  async exigirAberto(tx: Prisma.TransactionClient = this.prisma) {
    const c = await tx.caixa.findFirst({ where: { usuarioId: this.usuario().id, status: 'ABERTO' }, include: incluir });
    if (!c) throw new BadRequestException('Abra o caixa antes de vender (menu Caixa)');
    return c;
  }

  async abrir(dto: AbrirCaixaDto) {
    const u = this.usuario();
    if (await this.prisma.caixa.findFirst({ where: { usuarioId: u.id, status: 'ABERTO' } })) {
      throw new BadRequestException('Você já tem um caixa aberto');
    }
    const ponto = await this.prisma.pontoVenda.findUnique({ where: { id: dto.pontoVendaId } });
    if (!ponto || !ponto.ativo) throw new BadRequestException('Ponto de venda não encontrado ou inativo');
    if (ponto.tipo === 'ONLINE') throw new BadRequestException('O site não tem caixa: escolha uma loja, bilheteria ou SAC');
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.caixa.create({ data: { usuarioId: u.id, pontoVendaId: ponto.id, valorInicial: dto.valorInicial }, include: incluir });
      await this.auditoria.registrar({
        acao: 'ABRIR',
        entidade: 'Caixa',
        entidadeId: c.id,
        depois: { pontoVenda: ponto.nome, valorInicial: formatarDinheiro(dto.valorInicial) },
        tx,
      });
      return { ...c, resumo: await this.resumo(c.id, tx) };
    });
  }

  async movimentar(dto: MovimentoDto) {
    const u = this.usuario();
    return this.prisma.$transaction(async (tx) => {
      const c = await this.exigirAberto(tx);
      if (dto.tipo === 'SANGRIA') {
        const { dinheiroEsperado } = await this.resumo(c.id, tx);
        if (dto.valor > dinheiroEsperado) {
          throw new BadRequestException(`A sangria passa do dinheiro em caixa (${formatarDinheiro(dinheiroEsperado)})`);
        }
      }
      await tx.movimentoCaixa.create({
        data: { caixaId: c.id, tipo: dto.tipo, valor: dto.valor, descricao: dto.descricao?.trim() || null, usuarioId: u.id },
      });
      await this.auditoria.registrar({
        acao: dto.tipo,
        entidade: 'Caixa',
        entidadeId: c.id,
        depois: { valor: formatarDinheiro(dto.valor), descricao: dto.descricao?.trim() || null },
        tx,
      });
      return { ...c, resumo: await this.resumo(c.id, tx) };
    });
  }

  async fechar(dto: FecharCaixaDto) {
    return this.prisma.$transaction(async (tx) => {
      const c = await this.exigirAberto(tx);
      const { dinheiroEsperado } = await this.resumo(c.id, tx);
      const fechado = await tx.caixa.update({
        where: { id: c.id },
        data: {
          status: 'FECHADO',
          fechadoEm: new Date(),
          valorContado: dto.valorContado,
          valorEsperado: dinheiroEsperado,
          observacao: dto.observacao?.trim() || null,
        },
        include: incluir,
      });
      await this.auditoria.registrar({
        acao: 'FECHAR',
        entidade: 'Caixa',
        entidadeId: c.id,
        depois: {
          valorEsperado: formatarDinheiro(dinheiroEsperado),
          valorContado: formatarDinheiro(dto.valorContado),
          diferenca: formatarDinheiro(dto.valorContado - dinheiroEsperado),
        },
        tx,
      });
      return { ...fechado, resumo: await this.resumo(c.id, tx) };
    });
  }

  /** Histórico: cada operador vê os seus; quem tem `financeiro.ver` vê todos (conferência). */
  async pesquisar(f: PesquisarCaixasDto) {
    const u = this.usuario();
    const todos = u.permissoes.includes('financeiro.ver');
    const where: Prisma.CaixaWhereInput = { status: f.status, usuarioId: todos ? f.usuarioId : u.id };
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.caixa.findMany({ where, include: incluir, orderBy: { id: 'desc' }, skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
      this.prisma.caixa.count({ where }),
    ]);
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  async detalhe(id: number) {
    const u = this.usuario();
    const c = await this.prisma.caixa.findUnique({
      where: { id },
      include: {
        ...incluir,
        movimentos: {
          orderBy: { id: 'asc' },
          include: {
            formaPagamento: { select: { id: true, nome: true, tipo: true } },
            pedido: { select: { id: true, codigo: true } },
            usuario: { select: { nome: true } },
          },
        },
      },
    });
    if (!c) throw new NotFoundException('Caixa não encontrado');
    if (c.usuarioId !== u.id && !u.permissoes.includes('financeiro.ver')) throw new ForbiddenException('Caixa de outro operador');
    return { ...c, resumo: await this.resumo(id) };
  }

  /**
   * Totais do caixa. Dinheiro esperado na gaveta = troco inicial + vendas em dinheiro
   * + suprimentos − sangrias − estornos em dinheiro.
   */
  async resumo(caixaId: number, tx: Prisma.TransactionClient = this.prisma) {
    const caixa = await tx.caixa.findUniqueOrThrow({ where: { id: caixaId } });
    const movs = await tx.movimentoCaixa.findMany({ where: { caixaId }, include: { formaPagamento: true } });
    const porForma = new Map<number, { formaPagamentoId: number; nome: string; tipo: string; vendas: number; estornos: number }>();
    let sangrias = 0;
    let suprimentos = 0;
    let dinheiroVendas = 0;
    let dinheiroEstornos = 0;
    for (const m of movs) {
      if (m.tipo === 'SANGRIA') sangrias += m.valor;
      if (m.tipo === 'SUPRIMENTO') suprimentos += m.valor;
      if ((m.tipo === 'VENDA' || m.tipo === 'ESTORNO') && m.formaPagamento) {
        const f = porForma.get(m.formaPagamento.id) ?? { formaPagamentoId: m.formaPagamento.id, nome: m.formaPagamento.nome, tipo: m.formaPagamento.tipo, vendas: 0, estornos: 0 };
        if (m.tipo === 'VENDA') f.vendas += m.valor;
        else f.estornos += m.valor;
        porForma.set(f.formaPagamentoId, f);
        if (m.formaPagamento.tipo === 'DINHEIRO') {
          if (m.tipo === 'VENDA') dinheiroVendas += m.valor;
          else dinheiroEstornos += m.valor;
        }
      }
    }
    const pedidos = await tx.pedido.aggregate({ where: { caixaId, status: 'PAGO' }, _count: true, _sum: { quantidade: true, total: true } });
    return {
      formas: [...porForma.values()].map((f) => ({ ...f, liquido: f.vendas - f.estornos })).sort((a, b) => a.nome.localeCompare(b.nome)),
      sangrias,
      suprimentos,
      totalVendas: [...porForma.values()].reduce((s, f) => s + f.vendas - f.estornos, 0),
      pedidos: pedidos._count,
      ingressos: pedidos._sum.quantidade ?? 0,
      dinheiroEsperado: caixa.valorInicial + dinheiroVendas + suprimentos - sangrias - dinheiroEstornos,
    };
  }
}
