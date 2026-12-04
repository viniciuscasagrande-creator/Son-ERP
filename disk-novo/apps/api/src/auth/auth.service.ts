import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import type { TemaUsuario, UsuarioSessao } from '@disk/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { PayloadAcesso } from './auth.guard';

interface PayloadRefresh {
  sub: number;
  versao: number;
  tipo: 'refresh';
}

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

@Injectable()
export class AuthService {
  // Tentativas de login erradas por login+IP. Em memória: basta para uma instância só;
  // com várias instâncias da API, mover para o Redis.
  private readonly tentativas = new Map<string, { erros: number; ate?: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async login(login: string, senha: string, ip?: string) {
    const chave = `${login.toLowerCase()}|${ip ?? ''}`;
    const t = this.tentativas.get(chave);
    if (t?.ate && t.ate > Date.now()) {
      throw new HttpException(
        'Muitas tentativas erradas. Tente de novo em alguns minutos.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { login },
      include: { perfil: true },
    });
    const ok = usuario?.ativo && (await compare(senha, usuario.senhaHash));
    if (!usuario || !ok) {
      const erros = (t?.erros ?? 0) + 1;
      this.tentativas.set(chave, {
        erros: erros >= MAX_TENTATIVAS ? 0 : erros,
        ate: erros >= MAX_TENTATIVAS ? Date.now() + BLOQUEIO_MS : undefined,
      });
      throw new UnauthorizedException('Login ou senha inválidos');
    }
    this.tentativas.delete(chave);

    await this.prisma.usuario.update({
      where: { id: usuario.id },
      data: { ultimoAcesso: new Date() },
    });
    await this.auditoria.registrar({
      acao: 'LOGIN',
      entidade: 'Usuario',
      entidadeId: usuario.id,
      usuario: { id: usuario.id, nome: usuario.nome },
    });
    return this.emitirTokens(usuario.id);
  }

  async refresh(refreshToken: string) {
    let payload: PayloadRefresh;
    try {
      payload = await this.jwt.verifyAsync<PayloadRefresh>(refreshToken, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Sessão expirada, faça login de novo');
    }
    const usuario = await this.prisma.usuario.findUnique({ where: { id: payload.sub } });
    if (payload.tipo !== 'refresh' || !usuario?.ativo || usuario.versaoToken !== payload.versao) {
      throw new UnauthorizedException('Sessão encerrada, faça login de novo');
    }
    return this.emitirTokens(usuario.id);
  }

  async trocarSenha(usuarioId: number, senhaAtual: string, novaSenha: string) {
    const usuario = await this.prisma.usuario.findUniqueOrThrow({ where: { id: usuarioId } });
    if (!(await compare(senhaAtual, usuario.senhaHash))) {
      throw new BadRequestException('Senha atual incorreta');
    }
    if (senhaAtual === novaSenha) {
      throw new BadRequestException('A nova senha precisa ser diferente da atual');
    }
    await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        senhaHash: await hash(novaSenha, 10),
        trocarSenha: false,
        versaoToken: { increment: 1 }, // derruba sessões abertas em outros lugares
      },
    });
    await this.auditoria.registrar({
      acao: 'TROCAR_SENHA',
      entidade: 'Usuario',
      entidadeId: usuarioId,
    });
    return this.emitirTokens(usuarioId);
  }

  async sessao(usuarioId: number): Promise<UsuarioSessao & { trocarSenha: boolean }> {
    const u = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      include: { perfil: true },
    });
    return {
      id: u.id,
      nome: u.nome,
      login: u.login,
      perfil: u.perfil.nome,
      permissoes: u.perfil.permissoes,
      trocarSenha: u.trocarSenha,
      tema: u.tema,
      tipo: u.tipo,
      produtorId: u.produtorId,
    };
  }

  /** Preferências pessoais (por enquanto, o tema). Não entram no log de alterações. */
  async salvarPreferencias(usuarioId: number, tema: TemaUsuario) {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { tema } });
    return this.sessao(usuarioId);
  }

  /** Sempre relê usuário e perfil do banco, então mudanças de permissão valem no próximo refresh. */
  private async emitirTokens(usuarioId: number) {
    const u = await this.prisma.usuario.findUniqueOrThrow({
      where: { id: usuarioId },
      include: { perfil: true },
    });
    const acesso: PayloadAcesso = {
      sub: u.id,
      nome: u.nome,
      login: u.login,
      perfil: u.perfil.nome,
      permissoes: u.perfil.permissoes,
      trocarSenha: u.trocarSenha,
      tipoUsuario: u.tipo,
      produtorId: u.produtorId,
      tipo: 'acesso',
    };
    const refresh: PayloadRefresh = { sub: u.id, versao: u.versaoToken, tipo: 'refresh' };
    return {
      accessToken: await this.jwt.signAsync(acesso),
      refreshToken: await this.jwt.signAsync(refresh, {
        secret: this.config.getOrThrow('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRA', '7d'),
      }),
      usuario: await this.sessao(u.id),
    };
  }
}
