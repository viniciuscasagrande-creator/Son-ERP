import { BadRequestException, Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { CancelarPedidoDto, ImpressaoDto, LoteDto, PesquisarPedidosDto, VenderDto } from './vendas.dto';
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

  @Get('pedidos')
  @Permissao('vendas.ver')
  pesquisar(@Query() f: PesquisarPedidosDto) {
    return this.service.pesquisar(f);
  }

  /** Quem já vendeu alguma vez (filtro "Vendedor" da pesquisa). */
  @Get('pedidos/vendedores')
  @Permissao('vendas.ver')
  vendedores() {
    return this.service.vendedores();
  }

  /** `?ids=1,2,3` (até 50), para a impressão em lote. */
  @Get('pedidos/lote')
  lote(@Query('ids') ids = '') {
    const lista = ids.split(',').filter(Boolean).map(Number);
    if (!lista.length || lista.length > 50 || lista.some((n) => !Number.isInteger(n) || n < 1)) {
      throw new BadRequestException('Informe de 1 a 50 pedidos');
    }
    return this.service.lote(lista);
  }

  @Post('pedidos/impressao-lote')
  impressaoLote(@Body() dto: LoteDto) {
    return this.service.impressaoLote(dto.pedidos);
  }

  @Post('pedidos/:id/cancelar')
  @Permissao('vendas.cancelar')
  cancelar(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelarPedidoDto) {
    return this.service.cancelar(id, dto);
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
