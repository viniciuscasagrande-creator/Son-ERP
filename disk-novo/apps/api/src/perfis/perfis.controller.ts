import { Body, Controller, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { SalvarPerfilDto } from './perfis.dto';
import { PerfisService } from './perfis.service';

@Controller('perfis')
@Permissao('usuarios.gerenciar')
export class PerfisController {
  constructor(private readonly service: PerfisService) {}

  @Get()
  listar() {
    return this.service.listar();
  }

  @Get('permissoes')
  permissoes() {
    return this.service.permissoesDisponiveis();
  }

  @Post()
  criar(@Body() dto: SalvarPerfilDto) {
    return this.service.criar(dto);
  }

  @Put(':id')
  atualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: SalvarPerfilDto) {
    return this.service.atualizar(id, dto);
  }
}
