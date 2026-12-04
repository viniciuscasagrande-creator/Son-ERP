import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { ClientesService } from './clientes.service';
import {
  AtualizarClienteDto,
  ComentarioDto,
  CriarClienteDto,
  PesquisarClientesDto,
} from './clientes.dto';

@Controller('clientes')
export class ClientesController {
  constructor(private readonly service: ClientesService) {}

  @Get()
  @Permissao('clientes.ver')
  pesquisar(@Query() filtros: PesquisarClientesDto) {
    return this.service.pesquisar(filtros);
  }

  @Get(':id')
  @Permissao('clientes.ver')
  buscar(@Param('id', ParseIntPipe) id: number) {
    return this.service.buscar(id);
  }

  @Post()
  @Permissao('clientes.editar')
  criar(@Body() dto: CriarClienteDto) {
    return this.service.criar(dto);
  }

  /** Edita dados, status, preferências e (se enviada) a lista completa de endereços. */
  @Patch(':id')
  @Permissao('clientes.editar')
  atualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: AtualizarClienteDto) {
    return this.service.atualizar(id, dto);
  }

  @Post(':id/comentarios')
  @Permissao('clientes.editar')
  comentar(@Param('id', ParseIntPipe) id: number, @Body() dto: ComentarioDto) {
    return this.service.comentar(id, dto.texto);
  }
}
