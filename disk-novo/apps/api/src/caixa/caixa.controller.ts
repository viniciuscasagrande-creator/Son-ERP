import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { AbrirCaixaDto, FecharCaixaDto, MovimentoDto, PesquisarCaixasDto } from './caixa.dto';
import { CaixaService } from './caixa.service';

@Controller('caixa')
@Permissao('caixa.operar')
export class CaixaController {
  constructor(private readonly service: CaixaService) {}

  /** Caixa aberto do usuário logado (null se não houver). */
  @Get('atual')
  async atual() {
    return { caixa: await this.service.atual() };
  }

  @Post('abrir')
  abrir(@Body() dto: AbrirCaixaDto) {
    return this.service.abrir(dto);
  }

  @Post('movimento')
  movimentar(@Body() dto: MovimentoDto) {
    return this.service.movimentar(dto);
  }

  @Post('fechar')
  fechar(@Body() dto: FecharCaixaDto) {
    return this.service.fechar(dto);
  }

  @Get()
  pesquisar(@Query() f: PesquisarCaixasDto) {
    return this.service.pesquisar(f);
  }

  @Get(':id')
  detalhe(@Param('id', ParseIntPipe) id: number) {
    return this.service.detalhe(id);
  }
}
