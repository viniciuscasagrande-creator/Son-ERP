import { Controller, Get, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Publico } from '../common/decorators';
import { ArmazenamentoService } from './armazenamento.service';

const tipos: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };

/** Imagens públicas (do site): /api/arquivos/publico/eventos/12/<uuid>.jpg */
@Controller('arquivos')
export class ArquivosController {
  constructor(private readonly armazenamento: ArmazenamentoService) {}

  @Get('publico/*caminho')
  @Publico()
  async publico(@Param('caminho') caminho: string | string[], @Res() res: Response) {
    const chave = `publico/${[].concat(caminho as never).join('/')}`;
    const ext = chave.split('.').pop() ?? '';
    const conteudo = await this.armazenamento.ler(tipos[ext] ? chave : 'publico/x/invalido.x');
    res.set({
      'Content-Type': tipos[ext],
      'X-Content-Type-Options': 'nosniff',
      // A chave tem um UUID novo a cada envio, então o arquivo nunca muda.
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    res.send(conteudo);
  }
}
