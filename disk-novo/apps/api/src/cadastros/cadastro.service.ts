import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import { PesquisarCadastroDto } from './cadastros.dto';

type Dados = Record<string, unknown>;

/** Nome do model no client do Prisma (prisma.local, prisma.produtor...). */
type Modelo =
  | 'local'
  | 'produtor'
  | 'pontoVenda'
  | 'formaPagamento'
  | 'modoEntrega'
  | 'genero'
  | 'modalidadeModelo'
  | 'grupoEvento';

export interface ConfigCadastro {
  modelo: Modelo;
  /** Nome da entidade no log de alterações. */
  entidade: string;
  /** Artigo + nome para mensagens: "o local", "a forma de pagamento". */
  rotulo: string;
  /** Campos de texto procurados pelo filtro "busca". */
  camposBusca: string[];
  orderBy: Dados | Dados[];
  include?: Dados;
  /** Nome único sem diferenciar maiúsculas (o índice do banco diferencia). */
  nomeUnico?: boolean;
  /** Ajusta e valida o DTO antes de gravar (limpa textos, valida documento...). */
  normalizar?: (dto: Dados) => Dados;
  /** Mensagem para violação de índice único (P2002). */
  mensagemDuplicado?: string;
}

/** '' ou só espaços viram null; o resto sem espaços nas pontas. Aplica a todos os campos texto. */
export function limparTextos(dto: Dados): Dados {
  const saida: Dados = {};
  for (const [k, v] of Object.entries(dto)) {
    if (typeof v === 'string') {
      const t = v.trim();
      saida[k] = t ? t : null;
    } else saida[k] = v;
  }
  return saida;
}

/**
 * Pesquisa, detalhe, criação e edição com log de alterações, comuns a todos os cadastros base.
 * Não há exclusão: desativar (ativo = false) tira o registro das listas de seleção.
 */
export class CadastroService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly cfg: ConfigCadastro,
  ) {}

  // O client do Prisma não tem um tipo comum para os delegates; o acesso fica concentrado aqui.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private delegate(tx: Prisma.TransactionClient = this.prisma): any {
    return tx[this.cfg.modelo];
  }

  async pesquisar(f: PesquisarCadastroDto) {
    const where: Dados = {};
    if (f.ativo !== undefined) where.ativo = f.ativo;
    const busca = f.busca?.trim();
    if (busca) {
      const digitos = busca.replace(/\D/g, '');
      const ou: Dados[] = this.cfg.camposBusca.map((c) => ({
        [c]: { contains: busca, mode: 'insensitive' },
      }));
      if (this.cfg.modelo === 'produtor' && digitos.length >= 3) {
        ou.push({ documento: { contains: digitos } });
      }
      const n = Number(busca);
      if (Number.isInteger(n) && n > 0 && n < 2 ** 31) ou.push({ id: n }, { codigoLegado: n });
      where.OR = ou;
    }

    const [itens, total] = await this.prisma.$transaction([
      this.delegate().findMany({
        where,
        include: this.cfg.include,
        orderBy: this.cfg.orderBy,
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
      }),
      this.delegate().count({ where }),
    ]);
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  async buscar(id: number) {
    const r = await this.delegate().findUnique({ where: { id }, include: this.cfg.include });
    if (!r) throw new NotFoundException(`Não encontrei ${this.cfg.rotulo}`);
    return r;
  }

  async criar(dto: object) {
    const dados = this.preparar(dto);
    await this.verificarNome(dados);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const r = await this.delegate(tx).create({ data: dados, include: this.cfg.include });
        await this.auditoria.registrar({
          acao: 'CRIAR',
          entidade: this.cfg.entidade,
          entidadeId: r.id,
          depois: r,
          tx,
        });
        return r;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async atualizar(id: number, dto: object) {
    const antes = await this.buscar(id);
    const dados = this.preparar(dto);
    await this.verificarNome(dados, id);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const depois = await this.delegate(tx).update({
          where: { id },
          data: dados,
          include: this.cfg.include,
        });
        await this.auditoria.registrar({
          acao: 'ALTERAR',
          entidade: this.cfg.entidade,
          entidadeId: id,
          antes,
          depois,
          tx,
        });
        return depois;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  private preparar(dto: object): Dados {
    const limpo = limparTextos({ ...dto });
    return this.cfg.normalizar ? this.cfg.normalizar(limpo) : limpo;
  }

  private async verificarNome(dados: Dados, idAtual?: number) {
    if (!this.cfg.nomeUnico || typeof dados.nome !== 'string') return;
    const existe = await this.delegate().findFirst({
      where: { nome: { equals: dados.nome, mode: 'insensitive' }, NOT: idAtual ? { id: idAtual } : undefined },
      select: { id: true },
    });
    if (existe) throw new ConflictException(`Já existe um cadastro com o nome "${dados.nome}"`);
  }

  private traduzirErro(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') {
        return new ConflictException(this.cfg.mensagemDuplicado ?? 'Já existe um cadastro com estes dados');
      }
      if (e.code === 'P2003') return new BadRequestException('Registro relacionado não encontrado');
    }
    return e;
  }
}
