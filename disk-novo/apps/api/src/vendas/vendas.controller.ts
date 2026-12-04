import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { ImpressaoDto, VenderDto } from './vendas.dto';
import { VendasService } from './vendas.service';

@Controller()
export class VendasController {
  constructor(private readonly service: VendasService) {}

  @Get('bilheteria/eventos')
  @Permissao('caixa.operar')
  eventos(@Query('busca') busca?: string) {
    return this.service.eventosDisponiveis(busca);
  }

  @Get('bilheteria/eventos/:id')
  @Permissao('caixa.operar')
  painel(@Param('id', ParseIntPipe) id: number) {
    return this.service.painel(id);
  }

  @Post('bilheteria/vender')
  @Permissao('caixa.operar')
  vender(@Body() dto: VenderDto) {
    return this.service.vender(dto);
  }

  /** O service libera para quem tem `vendas.ver` ou para o próprio vendedor. */
  @Get('pedidos/:id')
  pedido(@Param('id', ParseIntPipe) id: number) {
    return this.service.pedido(id);
  }

  @Post('pedidos/:id/impressao')
  impressao(@Param('id', ParseIntPipe) id: number, @Body() dto: ImpressaoDto) {
    return this.service.registrarImpressao(id, dto.ingressos);
  }

  @Get('clientes/:id/pedidos')
  @Permissao('clientes.ver')
  doCliente(@Param('id', ParseIntPipe) id: number) {
    return this.service.doCliente(id);
  }
}
