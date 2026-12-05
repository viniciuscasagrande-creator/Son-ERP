import 'reflect-metadata';
import { criarApp } from './configurar';

async function bootstrap() {
  const app = await criarApp();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  console.log(`API rodando em http://localhost:${port}/api`);
}
bootstrap();
