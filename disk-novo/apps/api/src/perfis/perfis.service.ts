import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Permissoes, PermissoesInfo, todasPermissoes } from '@disk/shared';
import { contexto } from '../common/contexto';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import { SalvarPerfilDto } from './perfis.dto';

@Injectable()
export class PerfisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar() {
    return this.prisma.perfil.findMany({
      orderBy: { nome: 'asc' },
      include: { _count: { select: { usuarios: true } } },
    });
  }

  permissoesDisponiveis() {
    return todasPermissoes.map((chave) => ({ chave, ...PermissoesInfo[chave] }));
  }

  async criar(dto: SalvarPerfilDto) {
    this.validar(dto.permissoes);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const p = await tx.perfil.create({ data: dto });
        await this.auditoria.registrar({
          acao: 'CRIAR',
          entidade: 'Perfil',
          entidadeId: p.id,
          depois: p,
          tx,
        });
        return p;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  async atualizar(id: number, dto: SalvarPerfilDto) {
    const antes = await this.prisma.perfil.findUnique({ where: { id } });
    if (!antes) throw new NotFoundException('Perfil não encontrado');
    this.validar(dto.permissoes);

    // Evita que o admin tire de si mesmo o acesso a esta tela e fique trancado do lado de fora.
    const eu = contexto.atual().usuario;
    if (eu && eu.perfil === antes.nome && !dto.permissoes.includes(Permissoes.USUARIOS_GERENCIAR)) {
      throw new BadRequestException(
        'Você não pode remover "Gerenciar usuários e perfis" do seu próprio perfil',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const depois = await tx.perfil.update({ where: { id }, data: dto });
        await this.auditoria.registrar({
          acao: 'ALTERAR',
          entidade: 'Perfil',
          entidadeId: id,
          antes: { ...antes, permissoes: [...antes.permissoes].sort() },
          depois: { ...depois, permissoes: [...depois.permissoes].sort() },
          tx,
        });
        return depois;
      });
    } catch (e) {
      throw this.traduzirErro(e);
    }
  }

  private validar(permissoes: string[]) {
    const invalidas = permissoes.filter((p) => !(todasPermissoes as string[]).includes(p));
    if (invalidas.length) throw new BadRequestException(`Permissões inválidas: ${invalidas.join(', ')}`);
  }

  private traduzirErro(e: unknown) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException('Já existe um perfil com este nome');
    }
    return e;
  }
}
