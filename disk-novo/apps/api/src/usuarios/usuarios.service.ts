import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { hash } from 'bcryptjs';
import { contexto } from '../common/contexto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AtualizarUsuarioDto,
  CriarUsuarioDto,
  PesquisarUsuariosDto,
  RedefinirSenhaDto,
} from './usuarios.dto';

// Nunca devolver senhaHash nem versaoToken.
const campos = {
  id: true,
  nome: true,
  login: true,
  email: true,
  ativo: true,
  trocarSenha: true,
  ultimoAcesso: true,
  perfilId: true,
  perfil: { select: { id: true, nome: true } },
  tipo: true,
  produtorId: true,
  produtor: { select: { id: true, nomeFantasia: true } },
  criadoEm: true,
} satisfies Prisma.UsuarioSelect;

@Injectable()
export class UsuariosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async pesquisar(f: PesquisarUsuariosDto) {
    const where: Prisma.UsuarioWhereInput = { ativo: f.ativo, tipo: f.tipo, produtorId: f.produtorId };
    if (f.busca) {
      where.OR = [
        { nome: { contains: f.busca, mode: 'insensitive' } },
        { login: { contains: f.busca, mode: 'insensitive' } },
        { email: { contains: f.busca, mode: 'insensitive' } },
      ];
    }
    const [itens, total] = await this.prisma.$transaction([
      this.prisma.usuario.findMany({
        where,
        select: campos,
        orderBy: { nome: 'asc' },
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
      }),
      this.prisma.usuario.count({ where }),
    ]);
    return { itens, total, page: f.page, pageSize: f.pageSize };
  }

  async buscar(id: number) {
    const u = await this.prisma.usuario.findUnique({ where: { id }, select: campos });
    if (!u) throw new NotFoundException('Usuário não encontrado');
    return u;
  }

  async criar(dto: CriarUsuarioDto) {
    await this.garantirPerfil(dto.perfilId);
    const { senha, ...resto } = dto;
    const dados = { ...resto, ...(await this.tipoEProdutor(resto.tipo ?? 'INTERNO', resto.produtorId ?? null)) };
    try {
      return await this.prisma.$transaction(async (tx) => {
        const u = await tx.usuario.create({
          data: { ...dados, senhaHash: await hash(senha, 10), trocarSenha: true },
          select: campos,
        });
        await this.auditoria.registrar({
          acao: 'CRIAR',
          entidade: 'Usuario',
          entidadeId: u.id,
          depois: u,
          tx,
        });
        return u;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async atualizar(id: number, dto: AtualizarUsuarioDto) {
    const antes = await this.buscar(id);
    if (id === contexto.atual().usuario?.id && dto.ativo === false) {
      throw new BadRequestException('Você não pode inativar o próprio usuário');
    }
    if (dto.perfilId) await this.garantirPerfil(dto.perfilId);
    const mudouAcesso = (dto.tipo !== undefined && dto.tipo !== antes.tipo) || (dto.produtorId !== undefined && dto.produtorId !== antes.produtorId);
    if (dto.tipo !== undefined || dto.produtorId !== undefined) {
      Object.assign(dto, await this.tipoEProdutor(dto.tipo ?? antes.tipo, dto.produtorId === undefined ? antes.produtorId : dto.produtorId));
    }
    if (mudouAcesso && id === contexto.atual().usuario?.id) {
      throw new BadRequestException('Você não pode mudar o tipo de acesso do próprio usuário');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const depois = await tx.usuario.update({
          where: { id },
          data: {
            ...dto,
            // Inativar derruba as sessões abertas do usuário.
            // Mudar o tipo de acesso também (o token antigo carrega o tipo).
            ...((dto.ativo === false && antes.ativo) || mudouAcesso ? { versaoToken: { increment: 1 } } : {}),
          },
          select: campos,
        });
        await this.auditoria.registrar({
          acao: dto.ativo === false && antes.ativo ? 'INATIVAR' : 'ALTERAR',
          entidade: 'Usuario',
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

  /** Admin define uma senha provisória; o usuário troca no próximo login. */
  async redefinirSenha(id: number, dto: RedefinirSenhaDto) {
    await this.buscar(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id },
        data: {
          senhaHash: await hash(dto.senha, 10),
          trocarSenha: true,
          versaoToken: { increment: 1 },
        },
      });
      await this.auditoria.registrar({
        acao: 'REDEFINIR_SENHA',
        entidade: 'Usuario',
        entidadeId: id,
        tx,
      });
    });
    return { ok: true };
  }

  /** Usuário de produtor precisa do produtor; usuário interno não tem produtor. */
  private async tipoEProdutor(tipo: 'INTERNO' | 'PRODUTOR', produtorId: number | null) {
    if (tipo === 'INTERNO') return { tipo, produtorId: null };
    if (!produtorId) throw new BadRequestException('Informe o produtor deste usuário');
    const p = await this.prisma.produtor.findUnique({ where: { id: produtorId } });
    if (!p || !p.ativo) throw new BadRequestException('Produtor não encontrado ou inativo');
    return { tipo, produtorId };
  }

  private async garantirPerfil(perfilId: number) {
    const existe = await this.prisma.perfil.findUnique({ where: { id: perfilId } });
    if (!existe) throw new BadRequestException('Perfil não encontrado');
  }

  private traduzirErro(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const campo = (e.meta?.target as string[] | undefined)?.join(', ') ?? 'campo';
      return new ConflictException(`Já existe um usuário com este ${campo}`);
    }
    return e;
  }
}
