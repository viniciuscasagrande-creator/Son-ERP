import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { AtualizarEventoDto, CriarEventoDto, PesquisarEventosDto } from './eventos.dto';
import { EventosService } from './eventos.service';

@Controller('eventos')
export class EventosController {
  constructor(private readonly service: EventosService) {}

  @Get()
  @Permissao('eventos.ver')
  pesquisar(@Query() filtros: PesquisarEventosDto) {
    return this.service.pesquisar(filtros);
  }

  @Get(':id')
  @Permissao('eventos.ver')
  buscar(@Param('id', ParseIntPipe) id: number) {
    return this.service.buscar(id);
  }

  /** Cria com nome, local e data; o resto é preenchido nas abas do cadastro. */
  @Post()
  @Permissao('eventos.editar')
  criar(@Body() dto: CriarEventoDto) {
    return this.service.criar(dto);
  }

  /** Edição parcial: cada aba manda só os seus campos (listas enviadas substituem as atuais). */
  @Patch(':id')
  @Permissao('eventos.editar')
  atualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: AtualizarEventoDto) {
    return this.service.atualizar(id, dto);
  }
}
