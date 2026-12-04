import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ClienteAuthService } from './cliente-auth.service';

export interface ClienteReq {
  id: number;
  nome: string;
  cpf: string | null;
  email: string | null;
  status: string;
}

/** Rotas da conta do cliente no site (use junto com @Publico(), que desliga o guard da equipe). */
@Injectable()
export class ClienteGuard implements CanActivate {
  constructor(private readonly auth: ClienteAuthService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Entre na sua conta para continuar');
    try {
      req.cliente = await this.auth.verificar(token);
    } catch {
      throw new UnauthorizedException('Sua sessão expirou: entre de novo');
    }
    return true;
  }
}

export const ClienteAtual = createParamDecorator((_: unknown, ctx: ExecutionContext): ClienteReq => ctx.switchToHttp().getRequest().cliente);
