import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { contexto, UsuarioReq } from '../common/contexto';
import { PERMISSOES, PERMITE_TROCAR_SENHA, PUBLICO } from '../common/decorators';

export interface PayloadAcesso {
  sub: number;
  nome: string;
  login: string;
  perfil: string;
  permissoes: string[];
  trocarSenha: boolean;
  tipoUsuario: 'INTERNO' | 'PRODUTOR';
  produtorId: number | null;
  tipo: 'acesso';
}

/**
 * Guard global: toda rota exige login, exceto as marcadas com @Publico().
 * Depois confere as permissões pedidas em @Permissao(...).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvo = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(PUBLICO, alvo)) return true;

    const req = ctx.switchToHttp().getRequest();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Faça login para continuar');

    let payload: PayloadAcesso;
    try {
      payload = await this.jwt.verifyAsync<PayloadAcesso>(token);
    } catch {
      throw new UnauthorizedException('Sessão expirada');
    }
    if (payload.tipo !== 'acesso') throw new UnauthorizedException('Token inválido');

    const usuario: UsuarioReq = {
      id: payload.sub,
      nome: payload.nome,
      login: payload.login,
      perfil: payload.perfil,
      permissoes: payload.permissoes,
      trocarSenha: payload.trocarSenha,
      // Tokens emitidos antes da fase 4b não têm o tipo: são da equipe interna.
      tipoUsuario: payload.tipoUsuario ?? 'INTERNO',
      produtorId: payload.produtorId ?? null,
    };
    req.usuario = usuario;
    contexto.definirUsuario(usuario);

    if (usuario.trocarSenha && !this.reflector.getAllAndOverride(PERMITE_TROCAR_SENHA, alvo)) {
      throw new ForbiddenException('Troque sua senha antes de continuar');
    }

    const exigidas = this.reflector.getAllAndOverride<string[]>(PERMISSOES, alvo) ?? [];
    const faltando = exigidas.filter((p) => !usuario.permissoes.includes(p));
    if (faltando.length) {
      throw new ForbiddenException(`Sem permissão: ${faltando.join(', ')}`);
    }
    return true;
  }
}
