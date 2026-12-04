import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Usuário autenticado, como vem no access token. */
export interface UsuarioReq {
  id: number;
  nome: string;
  login: string;
  perfil: string;
  permissoes: string[];
  trocarSenha: boolean;
  /** PRODUTOR só enxerga os eventos em que é responsável. */
  tipoUsuario: 'INTERNO' | 'PRODUTOR';
  produtorId: number | null;
}

interface Contexto {
  ip?: string;
  usuario?: UsuarioReq;
}

// Guarda dados da requisição atual (usuário e IP) sem precisar passá-los de função em função.
// Usado pela auditoria para saber quem fez cada alteração.
const armazenamento = new AsyncLocalStorage<Contexto>();

export const contexto = {
  atual: (): Contexto => armazenamento.getStore() ?? {},
  definirUsuario(usuario: UsuarioReq) {
    const store = armazenamento.getStore();
    if (store) store.usuario = usuario;
  },
};

@Injectable()
export class ContextoMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    armazenamento.run({ ip: req.ip }, () => next());
  }
}
