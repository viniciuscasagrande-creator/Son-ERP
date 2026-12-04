import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Endereco, Prisma } from '@prisma/client';
import { cpfValido, somenteDigitos } from '@disk/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { contexto } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AtualizarClienteDto,
  CriarClienteDto,
  EnderecoDto,
  PesquisarClientesDto,
} from './clientes.dto';

const incluirDetalhe = {
  enderecos: { orderBy: [{ principal: 'desc' }, { id: 'asc' }] },
  comentarios: {
    orderBy: { criadoEm: 'desc' },
    include: { usuario: { select: { id: true, nome: true } } },
  },
} satisfies Prisma.ClienteInclude;

const CAMPOS_ENDERECO = ['rua', 'numero', 'complemento', 'bairro', 'cidade', 'uf', 'cep', 'referencia', 'principal'] as const;

/** '' ou só espaços viram null; o resto vem sem espaços nas pontas. */
const limpar = (v?: string | null) => {
  const t = v?.trim();
  return t ? t : null;
};
const digitosOuNulo = (v?: string | null) => {
  const d = v ? somenteDigitos(v) : '';
  return d ? d : null;
};

@Injectable()
export class ClientesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async pesquisar(f: PesquisarClientesDto) {
    const where: Prisma.ClienteWhereInput = { status: f.status };
    const filtros: Prisma.ClienteWhereInput[] = [];

    if (f.codigo) {
      const n = Number(f.codigo) || -1;
      filtros.push({ OR: [{ id: n }, { codigoLegado: n }] });
    }
    if (f.documento) where.cpf = somenteDigitos(f.documento);
    if (f.nome) where.nome = { contains: f.nome.trim(), mode: 'insensitive' };
    if (f.email) where.email = { contains: f.email.trim(), mode: 'insensitive' };
    if (f.rg) where.rg = f.rg.trim();
    if (f.telefone) {
      const t = somenteDigitos(f.telefone);
      filtros.push({ OR: [{ celular: { contains: t } }, { telResidencial: { contains: t } }] });
    }
    if (filtros.length) where.AND = filtros;

    const [itens, total] = await this.prisma.$transaction([
      this.prisma.cliente.findMany({
        where,
        orderBy: { nome: 'asc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
      }),
      this.prisma.cliente.count({ where }),
    ]);
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  async buscar(id: number) {
    const cliente = await this.prisma.cliente.findUnique({ where: { id }, include: incluirDetalhe });
    if (!cliente) throw new NotFoundException('Cliente não encontrado');
    return cliente;
  }

  async criar(dto: CriarClienteDto) {
    const dados = this.normalizar(dto);
    const enderecos = this.normalizarEnderecos(dto.enderecos ?? []);
    const aceitou = dados.aceitaEmail || dados.aceitaWhatsapp || dados.aceitaSms;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const cliente = await tx.cliente.create({
          data: {
            ...dados,
            nome: dados.nome!,
            consentimentoEm: aceitou ? new Date() : null,
            enderecos: enderecos.length ? { create: enderecos.map(({ id: _, ...e }) => e) } : undefined,
          },
          include: incluirDetalhe,
        });
        await this.auditoria.registrar({
          acao: 'CRIAR',
          entidade: 'Cliente',
          entidadeId: cliente.id,
          depois: { ...cliente, ...this.achatarEnderecos(cliente.enderecos) },
          tx,
        });
        return cliente;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async atualizar(id: number, dto: AtualizarClienteDto) {
    const antes = await this.buscar(id);
    const dados = this.normalizar(dto);

    // Consentimento: registra a data quando passa de "nenhum canal" para "algum canal".
    const canais = (c: { aceitaEmail: boolean; aceitaWhatsapp: boolean; aceitaSms: boolean }) =>
      c.aceitaEmail || c.aceitaWhatsapp || c.aceitaSms;
    const depoisCanais = { ...antes, ...dados } as typeof antes;
    if (!canais(antes) && canais(depoisCanais)) dados.consentimentoEm = new Date();
    if (!canais(depoisCanais)) dados.consentimentoEm = null;

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.cliente.update({ where: { id }, data: dados });
        if (dto.enderecos) await this.sincronizarEnderecos(tx, id, antes.enderecos, dto.enderecos);

        const depois = await tx.cliente.findUniqueOrThrow({ where: { id }, include: incluirDetalhe });
        const enderecosAntes = this.achatarEnderecos(antes.enderecos);
        const enderecosDepois = this.achatarEnderecos(depois.enderecos);
        // Endereço removido: os campos dele aparecem no log indo para vazio.
        for (const chave of Object.keys(enderecosAntes)) {
          if (!(chave in enderecosDepois)) enderecosDepois[chave] = null;
        }
        await this.auditoria.registrar({
          acao: dto.status && dto.status !== antes.status ? `STATUS_${dto.status}` : 'ALTERAR',
          entidade: 'Cliente',
          entidadeId: id,
          antes: { ...antes, ...enderecosAntes },
          depois: { ...depois, ...enderecosDepois },
          tx,
        });
        return depois;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async comentar(id: number, texto: string) {
    await this.buscar(id);
    const usuario = contexto.atual().usuario;
    if (!usuario) throw new BadRequestException('Usuário não identificado');
    return this.prisma.clienteComentario.create({
      data: { clienteId: id, usuarioId: usuario.id, texto: texto.trim() },
      include: { usuario: { select: { id: true, nome: true } } },
    });
  }

  // ---------- auxiliares ----------

  /** Padroniza o que chega do formulário: maiúsculas no nome, só dígitos em CPF e telefones. */
  private normalizar(dto: AtualizarClienteDto) {
    const d: Prisma.ClienteUncheckedUpdateInput & Prisma.ClienteUncheckedCreateInput = {} as never;
    if (dto.nome !== undefined) d.nome = dto.nome.trim().toUpperCase();
    if (dto.cpf !== undefined) {
      const cpf = digitosOuNulo(dto.cpf);
      if (cpf && !cpfValido(cpf)) throw new BadRequestException('CPF inválido');
      d.cpf = cpf;
    }
    if (dto.rg !== undefined) d.rg = limpar(dto.rg)?.toUpperCase() ?? null;
    if (dto.nascimento !== undefined) {
      const n = limpar(dto.nascimento);
      if (n && new Date(n) > new Date()) throw new BadRequestException('Data de nascimento no futuro');
      d.nascimento = n ? new Date(n) : null;
    }
    if (dto.email !== undefined) d.email = limpar(dto.email)?.toLowerCase() ?? null;
    if (dto.telResidencial !== undefined) d.telResidencial = digitosOuNulo(dto.telResidencial);
    if (dto.celular !== undefined) d.celular = digitosOuNulo(dto.celular);
    if (dto.status !== undefined) d.status = dto.status;
    if (dto.aceitaEmail !== undefined) d.aceitaEmail = dto.aceitaEmail;
    if (dto.aceitaWhatsapp !== undefined) d.aceitaWhatsapp = dto.aceitaWhatsapp;
    if (dto.aceitaSms !== undefined) d.aceitaSms = dto.aceitaSms;
    return d;
  }

  /** Limpa os campos e garante exatamente um endereço principal (o marcado, ou o primeiro). */
  private normalizarEnderecos(lista: EnderecoDto[]) {
    const enderecos = lista.map((e) => ({
      id: e.id,
      rua: e.rua.trim().toUpperCase(),
      numero: limpar(e.numero),
      complemento: limpar(e.complemento)?.toUpperCase() ?? null,
      bairro: limpar(e.bairro)?.toUpperCase() ?? null,
      cidade: e.cidade.trim().toUpperCase(),
      uf: e.uf.trim().toUpperCase(),
      cep: digitosOuNulo(e.cep),
      referencia: limpar(e.referencia),
      principal: !!e.principal,
    }));
    const indicePrincipal = Math.max(0, enderecos.findIndex((e) => e.principal));
    enderecos.forEach((e, i) => (e.principal = i === indicePrincipal));
    for (const e of enderecos) {
      if (e.cep && e.cep.length !== 8) throw new BadRequestException(`CEP inválido: ${e.cep}`);
    }
    return enderecos;
  }

  /** A lista enviada vira a lista do cliente: atualiza os que têm id, cria os novos, apaga os ausentes. */
  private async sincronizarEnderecos(
    tx: Prisma.TransactionClient,
    clienteId: number,
    atuais: Endereco[],
    enviados: EnderecoDto[],
  ) {
    const lista = this.normalizarEnderecos(enviados);
    const idsAtuais = new Set(atuais.map((e) => e.id));
    for (const e of lista) {
      if (e.id !== undefined && !idsAtuais.has(e.id)) {
        throw new BadRequestException(`Endereço ${e.id} não pertence a este cliente`);
      }
    }
    const manter = new Set(lista.filter((e) => e.id !== undefined).map((e) => e.id));
    const remover = atuais.filter((e) => !manter.has(e.id)).map((e) => e.id);
    if (remover.length) await tx.endereco.deleteMany({ where: { id: { in: remover }, clienteId } });

    for (const { id, ...dados } of lista) {
      if (id !== undefined) await tx.endereco.update({ where: { id }, data: dados });
      else await tx.endereco.create({ data: { ...dados, clienteId } });
    }
  }

  /** Endereços em formato chave/valor para o log: "endereco#12.rua" = "RUA X". */
  private achatarEnderecos(enderecos: Endereco[]) {
    const saida: Record<string, unknown> = {};
    for (const e of enderecos) {
      for (const campo of CAMPOS_ENDERECO) saida[`endereco#${e.id}.${campo}`] = e[campo];
    }
    return saida;
  }

  private traduzirErro(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const alvo = String((e.meta?.target as string[] | undefined) ?? '');
      if (alvo.includes('cpf')) return new ConflictException('Já existe um cliente com este CPF');
      if (alvo.includes('email')) return new ConflictException('Já existe um cliente com este e-mail');
      return new ConflictException('Cliente duplicado');
    }
    return e;
  }
}
