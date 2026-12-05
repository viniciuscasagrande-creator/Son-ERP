import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

/** Cria a API com a mesma configuração no servidor comum (main.ts) e na função da Vercel (serverless.ts). */
export async function criarApp(): Promise<INestApplication> {
  // rawBody: o webhook do gateway confere a assinatura sobre o corpo exato recebido.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  app.setGlobalPrefix('api');
  // Atrás da Vercel/Render o IP do cliente vem em X-Forwarded-For (vai para o log de auditoria).
  if (process.env.VERCEL || process.env.TRUST_PROXY) app.set('trust proxy', true);
  // Em produção o painel chama a API pelo mesmo domínio; CORS_ORIGEM libera outras origens.
  const origens = (process.env.CORS_ORIGEM ?? 'http://localhost:5173').split(',').map((o) => o.trim());
  app.enableCors({ origin: origens, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  return app;
}
