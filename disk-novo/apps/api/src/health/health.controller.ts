import { Controller, Get } from '@nestjs/common';
import { Publico } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

@Publico()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  status() {
    return { status: 'ok', horario: new Date().toISOString() };
  }

  @Get('db')
  async banco() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { banco: 'ok' };
    } catch (e) {
      const linhas = (e as Error).message.split('\n').map((l) => l.trim()).filter(Boolean);
      return { banco: 'erro', detalhe: linhas.at(-1) ?? 'sem detalhes' };
    }
  }
}
