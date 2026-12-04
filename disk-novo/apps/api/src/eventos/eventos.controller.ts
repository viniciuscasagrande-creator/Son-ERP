import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Permissao } from '../common/decorators';
import { PaginacaoDto } from '../common/paginacao';
import { ArquivoEnviado, EventoArquivosService, MAX_DOCUMENTO } from './evento-arquivos.service';
import {
  AtualizarDocumentoDto,
  AtualizarEventoDto,
  AtualizarImagemDto,
  CriarEventoDto,
  EnviarDocumentoDto,
  OrdemImagensDto,
  PesquisarEventosDto,
  TipoImagemDto,
} from './eventos.dto';
import { EventosService } from './eventos.service';

// Arquivos ficam na memória só durante o envio; o limite fino (5 MB imagem, 20 MB documento) é no service.
const upload = FileInterceptor('arquivo', { limits: { fileSize: MAX_DOCUMENTO + 1, files: 1 } });

@Controller('eventos')
export class EventosController {
  constructor(
    private readonly service: EventosService,
    private readonly arquivos: EventoArquivosService,
  ) {}

  @Get()
  @Permissao('eventos.ver')
  pesquisar(@Query() filtros: PesquisarEventosDto) {
    return this.service.pesquisar(filtros);
  }

  @Get(':id')
  @Permissao('eventos.ver')
  buscar(@Param('id', ParseIntPipe) id: number) {
    return this.service.ver(id);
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

  @Get(':id/responsaveis-disponiveis')
  @Permissao('eventos.editar')
  responsaveisDisponiveis(@Param('id', ParseIntPipe) id: number, @Query('produtores') produtores?: string) {
    const ids = produtores === undefined ? undefined : produtores.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
    return this.service.responsaveisDisponiveis(id, ids);
  }

  @Get(':id/log-produtores')
  @Permissao('auditoria.ver')
  logProdutores(@Param('id', ParseIntPipe) id: number, @Query() p: PaginacaoDto) {
    return this.service.logProdutores(id, p.page, p.pageSize);
  }

  // ---- Imagens (multipart: arquivo + tipo GALERIA|BANNER) ----

  @Post(':id/imagens')
  @Permissao('eventos.editar')
  @UseInterceptors(upload)
  enviarImagem(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @Body() dto: TipoImagemDto,
  ) {
    return this.arquivos.enviarImagem(id, arquivo, dto.tipo);
  }

  @Put(':id/imagens/ordem')
  @Permissao('eventos.editar')
  ordenarImagens(@Param('id', ParseIntPipe) id: number, @Body() dto: OrdemImagensDto) {
    return this.arquivos.ordenar(id, dto.ids);
  }

  @Patch(':id/imagens/:imagemId')
  @Permissao('eventos.editar')
  atualizarImagem(
    @Param('id', ParseIntPipe) id: number,
    @Param('imagemId', ParseIntPipe) imagemId: number,
    @Body() dto: AtualizarImagemDto,
  ) {
    return dto.principal ? this.arquivos.definirPrincipal(id, imagemId) : this.service.ver(id);
  }

  @Delete(':id/imagens/:imagemId')
  @Permissao('eventos.editar')
  removerImagem(@Param('id', ParseIntPipe) id: number, @Param('imagemId', ParseIntPipe) imagemId: number) {
    return this.arquivos.removerImagem(id, imagemId);
  }

  // ---- Documentação (multipart: arquivo + nome + comentario) ----

  @Post(':id/documentos')
  @Permissao('eventos.editar')
  @UseInterceptors(upload)
  enviarDocumento(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() arquivo: ArquivoEnviado | undefined,
    @Body() dto: EnviarDocumentoDto,
  ) {
    return this.arquivos.enviarDocumento(id, arquivo, dto);
  }

  @Patch(':id/documentos/:documentoId')
  @Permissao('eventos.editar')
  atualizarDocumento(
    @Param('id', ParseIntPipe) id: number,
    @Param('documentoId', ParseIntPipe) documentoId: number,
    @Body() dto: AtualizarDocumentoDto,
  ) {
    return this.arquivos.atualizarDocumento(id, documentoId, dto);
  }

  /** Sempre como download (nunca abre como página no navegador). */
  @Get(':id/documentos/:documentoId/arquivo')
  @Permissao('eventos.ver')
  async baixarDocumento(
    @Param('id', ParseIntPipe) id: number,
    @Param('documentoId', ParseIntPipe) documentoId: number,
    @Res() res: Response,
  ) {
    const { doc, conteudo } = await this.arquivos.baixarDocumento(id, documentoId);
    res.set({
      'Content-Type': doc.mime,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(doc.nomeArquivo)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.send(conteudo);
  }
}
