import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  // rawBody: o webhook do gateway confere a assinatura sobre o corpo exato recebido.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.setGlobalPrefix('api');
  // Em produção o painel chama a API pelo mesmo domínio (proxy); CORS_ORIGEM libera outras origens.
  const origens = (process.env.CORS_ORIGEM ?? 'http://localhost:5173').split(',').map((o) => o.trim());
  app.enableCors({ origin: origens, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`API rodando em http://localhost:${port}/api`);
}
bootstrap();
