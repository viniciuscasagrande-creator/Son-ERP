import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { CancelarRepasseDto, ConfigBorderoDto, DespesaDto, EventosFinanceiroDto, ReabrirDto, RepasseDto } from './financeiro.dto';
import { FinanceiroService } from './financeiro.service';

/** Menu Financeiro: borderô, despesas, fechamento e repasse ao produtor. */
@Controller('financeiro')
@Permissao('financeiro.ver')
export class FinanceiroController {
  constructor(private readonly service: FinanceiroService) {}

  @Get('eventos')
  eventos(@Query() f: EventosFinanceiroDto) {
    return this.service.eventos(f);
  }

  @Get('eventos/:id/bordero')
  bordero(@Param('id', ParseIntPipe) id: number) {
    return this.service.bordero(id);
  }

  @Put('eventos/:id/bordero/config')
  @Permissao('financeiro.ver', 'financeiro.editar')
  config(@Param('id', ParseIntPipe) id: number, @Body() dto: ConfigBorderoDto) {
    return this.service.salvarConfig(id, dto);
  }

  @Get('eventos/:id/despesas')
  despesas(@Param('id', ParseIntPipe) id: number) {
    return this.service.despesas(id);
  }

  @Post('eventos/:id/despesas')
  @Permissao('financeiro.ver', 'financeiro.editar')
  criarDespesa(@Param('id', ParseIntPipe) id: number, @Body() dto: DespesaDto) {
    return this.service.criarDespesa(id, dto);
  }

  @Put('despesas/:id')
  @Permissao('financeiro.ver', 'financeiro.editar')
  editarDespesa(@Param('id', ParseIntPipe) id: number, @Body() dto: DespesaDto) {
    return this.service.editarDespesa(id, dto);
  }

  @Delete('despesas/:id')
  @Permissao('financeiro.ver', 'financeiro.editar')
  excluirDespesa(@Param('id', ParseIntPipe) id: number) {
    return this.service.excluirDespesa(id);
  }

  @Post('eventos/:id/fechamento')
  @Permissao('financeiro.ver', 'financeiro.editar')
  fechar(@Param('id', ParseIntPipe) id: number) {
    return this.service.fechar(id);
  }

  @Post('eventos/:id/fechamento/reabrir')
  @Permissao('financeiro.ver', 'financeiro.editar')
  reabrir(@Param('id', ParseIntPipe) id: number, @Body() dto: ReabrirDto) {
    return this.service.reabrir(id, dto);
  }

  @Get('eventos/:id/fechamentos')
  historico(@Param('id', ParseIntPipe) id: number) {
    return this.service.historico(id);
  }

  @Get('eventos/:id/repasses')
  repasses(@Param('id', ParseIntPipe) id: number) {
    return this.service.repasses(id);
  }

  @Post('eventos/:id/repasses')
  @Permissao('financeiro.ver', 'financeiro.editar')
  registrarRepasse(@Param('id', ParseIntPipe) id: number, @Body() dto: RepasseDto) {
    return this.service.registrarRepasse(id, dto);
  }

  @Post('repasses/:id/cancelar')
  @Permissao('financeiro.ver', 'financeiro.editar')
  cancelarRepasse(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelarRepasseDto) {
    return this.service.cancelarRepasse(id, dto);
  }
}
