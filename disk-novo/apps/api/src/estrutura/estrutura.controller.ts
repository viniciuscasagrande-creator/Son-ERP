import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { AtualizarAreaDto, CriarAreaDto, OrdemAreasDto, TabelaPrecosDto, VendaRapidaDto } from './estrutura.dto';
import { EstruturaService } from './estrutura.service';

/**
 * Leitura: `eventos.ver`. Alterações: o service confere `eventos.editar` (equipe interna)
 * ou a permissão por evento do produtor (editar áreas / editar preços).
 */
@Controller('eventos/:id')
export class EstruturaController {
  constructor(private readonly service: EstruturaService) {}

  @Get('estrutura')
  @Permissao('eventos.ver')
  ver(@Param('id', ParseIntPipe) id: number) {
    return this.service.ver(id);
  }

  @Get('precos')
  @Permissao('eventos.ver')
  precos(@Param('id', ParseIntPipe) id: number, @Query() q: TabelaPrecosDto) {
    return this.service.tabelaPrecos(id, q.pontoVendaId);
  }

  @Post('areas')
  criar(@Param('id', ParseIntPipe) id: number, @Body() dto: CriarAreaDto) {
    return this.service.criarArea(id, dto);
  }

  @Put('areas/ordem')
  ordenar(@Param('id', ParseIntPipe) id: number, @Body() dto: OrdemAreasDto) {
    return this.service.ordenar(id, dto.ids);
  }

  @Patch('areas/:areaId')
  atualizar(@Param('id', ParseIntPipe) id: number, @Param('areaId', ParseIntPipe) areaId: number, @Body() dto: AtualizarAreaDto) {
    return this.service.atualizarArea(id, areaId, dto);
  }

  @Delete('areas/:areaId')
  remover(@Param('id', ParseIntPipe) id: number, @Param('areaId', ParseIntPipe) areaId: number) {
    return this.service.removerArea(id, areaId);
  }

  @Put('venda-rapida')
  vendaRapida(@Param('id', ParseIntPipe) id: number, @Body() dto: VendaRapidaDto) {
    return this.service.salvarVendaRapida(id, dto.itens);
  }
}
