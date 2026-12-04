import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Type,
  ValidationPipe,
} from '@nestjs/common';
import { Permissao } from '../common/decorators';
import { CadastroService } from './cadastro.service';
import { PesquisarCadastroDto } from './cadastros.dto';

/**
 * Cria o controller REST de um cadastro base:
 *   GET  /<rota>?busca=&ativo=&page=&pageSize=   pesquisa (qualquer usuário logado: alimenta as listas de seleção)
 *   GET  /<rota>/:id                             detalhe
 *   POST /<rota>                                 criar   (cadastros.editar)
 *   PUT  /<rota>/:id                             salvar  (cadastros.editar), recebe o registro inteiro
 *
 * O DTO chega por parâmetro, então a validação usa `expectedType` (o tipo genérico some na compilação).
 */
export function criarCadastroController(rota: string, token: string, dto: Type<object>) {
  const validar = new ValidationPipe({ whitelist: true, transform: true, expectedType: dto });

  @Controller(rota)
  class CadastroController {
    constructor(@Inject(token) readonly service: CadastroService) {}

    @Get()
    pesquisar(@Query() filtros: PesquisarCadastroDto) {
      return this.service.pesquisar(filtros);
    }

    @Get(':id')
    buscar(@Param('id', ParseIntPipe) id: number) {
      return this.service.buscar(id);
    }

    @Post()
    @Permissao('cadastros.editar')
    criar(@Body(validar) corpo: object) {
      return this.service.criar(corpo);
    }

    @Put(':id')
    @Permissao('cadastros.editar')
    salvar(@Param('id', ParseIntPipe) id: number, @Body(validar) corpo: object) {
      return this.service.atualizar(id, corpo);
    }
  }

  return CadastroController;
}
