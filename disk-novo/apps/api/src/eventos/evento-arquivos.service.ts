import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ArmazenamentoService } from '../armazenamento/armazenamento.service';
import { detectarDocumento, detectarImagem, dimensoes } from '../armazenamento/tipos-arquivo';
import { contexto } from '../common/contexto';
import { PrismaService } from '../prisma/prisma.service';
import { AtualizarDocumentoDto, EnviarDocumentoDto } from './eventos.dto';
import { EventosService } from './eventos.service';

export const MAX_IMAGEM = 5 * 1024 * 1024;
export const MAX_DOCUMENTO = 20 * 1024 * 1024;

export interface ArquivoEnviado {
  originalname: string;
  size: number;
  buffer: Buffer;
}

/** O multer lê o nome do arquivo como latin1; nomes com acento chegam embaralhados. */
function nomeOriginal(nome: string) {
  const utf8 = Buffer.from(nome, 'latin1').toString('utf8');
  const limpo = (/[\u0080-\u00ff]/.test(nome) && !utf8.includes('\ufffd') ? utf8 : nome).replace(/[\\/]/g, '_');
  return limpo.slice(-200) || 'arquivo';
}

/** Imagens (públicas, para o site) e documentos (privados) do evento. */
@Injectable()
export class EventoArquivosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventos: EventosService,
    private readonly armazenamento: ArmazenamentoService,
  ) {}

  async enviarImagem(eventoId: number, arquivo: ArquivoEnviado | undefined, tipo: 'GALERIA' | 'BANNER' = 'GALERIA') {
    this.eventos.exigirInterno();
    if (!arquivo) throw new BadRequestException('Escolha uma imagem');
    if (arquivo.size > MAX_IMAGEM) throw new BadRequestException('A imagem pode ter no máximo 5 MB');
    const formato = detectarImagem(arquivo.buffer);
    if (!formato) throw new BadRequestException('Envie uma imagem JPG, PNG, WebP ou GIF');
    const antes = await this.eventos.buscar(eventoId);

    const chave = this.armazenamento.novaChave('publico', `eventos/${eventoId}`, formato.ext);
    await this.armazenamento.salvar(chave, arquivo.buffer);
    const nome = nomeOriginal(arquivo.originalname);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const mesmas = antes.imagens.filter((i) => i.tipo === tipo);
        await tx.eventoImagem.create({
          data: {
            eventoId,
            tipo,
            chave,
            nomeOriginal: nome,
            mime: formato.mime,
            tamanho: arquivo.size,
            ...dimensoes(arquivo.buffer, formato.mime),
            ordem: Math.max(0, ...mesmas.map((i) => i.ordem)) + 1,
            // A primeira foto da galeria vira a principal.
            principal: tipo === 'GALERIA' && !mesmas.some((i) => i.principal),
          },
        });
        return this.eventos.registrarMudanca(tx, eventoId, antes, 'IMAGEM_ENVIAR');
      });
    } catch (e) {
      await this.armazenamento.apagar(chave);
      throw e;
    }
  }

  /** Marca a imagem principal da galeria (a que aparece na vitrine do site). */
  async definirPrincipal(eventoId: number, imagemId: number) {
    this.eventos.exigirInterno();
    const antes = await this.eventos.buscar(eventoId);
    const img = this.imagem(antes, imagemId);
    if (img.tipo !== 'GALERIA') throw new BadRequestException('Só uma imagem da galeria pode ser a principal');
    return this.prisma.$transaction(async (tx) => {
      await tx.eventoImagem.updateMany({ where: { eventoId, tipo: 'GALERIA' }, data: { principal: false } });
      await tx.eventoImagem.update({ where: { id: imagemId }, data: { principal: true } });
      return this.eventos.registrarMudanca(tx, eventoId, antes, 'ALTERAR');
    });
  }

  /** Nova ordem das imagens de um tipo (lista com todos os ids daquele tipo). */
  async ordenar(eventoId: number, ids: number[]) {
    this.eventos.exigirInterno();
    const antes = await this.eventos.buscar(eventoId);
    const imagens = ids.map((id) => this.imagem(antes, id));
    const tipo = imagens[0]?.tipo;
    const doTipo = antes.imagens.filter((i) => i.tipo === tipo);
    if (!tipo || imagens.some((i) => i.tipo !== tipo) || new Set(ids).size !== doTipo.length || ids.length !== doTipo.length) {
      throw new BadRequestException('Envie todas as imagens do mesmo tipo, na nova ordem');
    }
    return this.prisma.$transaction(async (tx) => {
      for (const [i, id] of ids.entries()) await tx.eventoImagem.update({ where: { id }, data: { ordem: i + 1 } });
      return this.eventos.registrarMudanca(tx, eventoId, antes, 'ALTERAR');
    });
  }

  async removerImagem(eventoId: number, imagemId: number) {
    this.eventos.exigirInterno();
    const antes = await this.eventos.buscar(eventoId);
    const img = this.imagem(antes, imagemId);
    const depois = await this.prisma.$transaction(async (tx) => {
      await tx.eventoImagem.delete({ where: { id: imagemId } });
      if (img.principal) {
        const proxima = antes.imagens.find((i) => i.tipo === 'GALERIA' && i.id !== imagemId);
        if (proxima) await tx.eventoImagem.update({ where: { id: proxima.id }, data: { principal: true } });
      }
      return this.eventos.registrarMudanca(tx, eventoId, antes, 'IMAGEM_REMOVER');
    });
    await this.armazenamento.apagar(img.chave);
    return depois;
  }

  async enviarDocumento(eventoId: number, arquivo: ArquivoEnviado | undefined, dto: EnviarDocumentoDto) {
    this.eventos.exigirInterno();
    if (!arquivo) throw new BadRequestException('Escolha um arquivo');
    if (arquivo.size > MAX_DOCUMENTO) throw new BadRequestException('O arquivo pode ter no máximo 20 MB');
    const nomeArquivo = nomeOriginal(arquivo.originalname);
    const formato = detectarDocumento(arquivo.buffer, nomeArquivo);
    if (!formato) throw new BadRequestException('Envie PDF, imagem, Word, Excel ou ZIP');
    const antes = await this.eventos.buscar(eventoId);

    const chave = this.armazenamento.novaChave('privado', `eventos/${eventoId}`, formato.ext);
    await this.armazenamento.salvar(chave, arquivo.buffer);
    const u = contexto.atual().usuario;
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.eventoDocumento.create({
          data: {
            eventoId,
            nome: dto.nome?.trim() || nomeArquivo.replace(/\.[^.]+$/, ''),
            comentario: dto.comentario?.trim() || null,
            chave,
            nomeArquivo,
            mime: formato.mime,
            tamanho: arquivo.size,
            enviadoPorId: u?.id ?? null,
            enviadoPor: u?.nome ?? null,
          },
        });
        return this.eventos.registrarMudanca(tx, eventoId, antes, 'DOCUMENTO_ENVIAR');
      });
    } catch (e) {
      await this.armazenamento.apagar(chave);
      throw e;
    }
  }

  async atualizarDocumento(eventoId: number, documentoId: number, dto: AtualizarDocumentoDto) {
    this.eventos.exigirInterno();
    const antes = await this.eventos.buscar(eventoId);
    if (!antes.documentos.some((d) => d.id === documentoId)) throw new NotFoundException('Documento não encontrado');
    if (dto.nome !== undefined && !dto.nome.trim()) throw new BadRequestException('Informe o nome do documento');
    return this.prisma.$transaction(async (tx) => {
      await tx.eventoDocumento.update({
        where: { id: documentoId },
        data: {
          nome: dto.nome?.trim(),
          comentario: dto.comentario === undefined ? undefined : dto.comentario?.trim() || null,
          status: dto.status,
        },
      });
      return this.eventos.registrarMudanca(tx, eventoId, antes, 'ALTERAR');
    });
  }

  /** Documentos são internos (contratos, alvarás...): o produtor não baixa. */
  async baixarDocumento(eventoId: number, documentoId: number) {
    if (contexto.atual().usuario?.tipoUsuario === 'PRODUTOR') {
      throw new ForbiddenException('A documentação do evento é de uso interno');
    }
    const doc = await this.prisma.eventoDocumento.findFirst({ where: { id: documentoId, eventoId } });
    if (!doc) throw new NotFoundException('Documento não encontrado');
    return { doc, conteudo: await this.armazenamento.ler(doc.chave) };
  }

  private imagem(e: Awaited<ReturnType<EventosService['buscar']>>, id: number) {
    const img = e.imagens.find((i) => i.id === id);
    if (!img) throw new NotFoundException('Imagem não encontrada');
    return img;
  }
}
