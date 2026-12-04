import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Permissao } from '../common/decorators';
import {
  AtualizarUsuarioDto,
  CriarUsuarioDto,
  PesquisarUsuariosDto,
  RedefinirSenhaDto,
} from './usuarios.dto';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
@Permissao('usuarios.gerenciar')
export class UsuariosController {
  constructor(private readonly service: UsuariosService) {}

  @Get()
  pesquisar(@Query() f: PesquisarUsuariosDto) {
    return this.service.pesquisar(f);
  }

  @Get(':id')
  buscar(@Param('id', ParseIntPipe) id: number) {
    return this.service.buscar(id);
  }

  @Post()
  criar(@Body() dto: CriarUsuarioDto) {
    return this.service.criar(dto);
  }

  @Patch(':id')
  atualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: AtualizarUsuarioDto) {
    return this.service.atualizar(id, dto);
  }

  @Post(':id/redefinir-senha')
  @HttpCode(200)
  redefinirSenha(@Param('id', ParseIntPipe) id: number, @Body() dto: RedefinirSenhaDto) {
    return this.service.redefinirSenha(id, dto);
  }
}
