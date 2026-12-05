import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { criarApp } from './configurar';

// Função da Vercel: a API sobe uma vez por instância e atende as requisições seguintes já pronta.
type Manipulador = (req: IncomingMessage, res: ServerResponse) => void;
let pronto: Promise<Manipulador> | undefined;

async function iniciar(): Promise<Manipulador> {
  const app = await criarApp();
  await app.init();
  return app.getHttpAdapter().getInstance() as Manipulador;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  pronto ??= iniciar().catch((e) => {
    pronto = undefined; // tenta de novo na próxima requisição (ex.: banco acordando)
    throw e;
  });
  (await pronto)(req, res);
}
