import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permissao as ChavePermissao } from '@disk/shared';
import type { UsuarioReq } from './contexto';

export const PUBLICO = 'publico';
export const PERMISSOES = 'permissoes';
export const PERMITE_TROCAR_SENHA = 'permiteTrocarSenha';

/** Rota sem login (ex.: /auth/login, /health). */
export const Publico = () => SetMetadata(PUBLICO, true);

/** Exige todas as permissões listadas no perfil do usuário. */
export const Permissao = (...chaves: ChavePermissao[]) => SetMetadata(PERMISSOES, chaves);

/** Rota liberada mesmo quando o usuário ainda precisa trocar a senha. */
export const PermiteTrocarSenha = () => SetMetadata(PERMITE_TROCAR_SENHA, true);

/** Injeta o usuário logado no parâmetro do controller. */
export const UsuarioAtual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioReq => ctx.switchToHttp().getRequest().usuario,
);
