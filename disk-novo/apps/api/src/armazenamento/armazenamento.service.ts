import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

/**
 * Onde ficam imagens e documentos. Em desenvolvimento, uma pasta local (`ARMAZENAMENTO_DIR`,
 * padrão `apps/api/armazenamento`). Em produção a mesma interface vai usar S3/Cloudflare R2:
 * o disco dos servidores grátis é apagado a cada deploy.
 *
 * Chaves começam com `publico/` (imagens do site, servidas sem login em /api/arquivos/...)
 * ou `privado/` (documentos, só baixados por rota com permissão).
 */
@Injectable()
export class ArmazenamentoService {
  private readonly raiz: string;

  constructor(config: ConfigService) {
    this.raiz = resolve(config.get('ARMAZENAMENTO_DIR', 'armazenamento'));
  }

  novaChave(area: 'publico' | 'privado', pasta: string, extensao: string) {
    return `${area}/${pasta}/${randomUUID()}.${extensao}`;
  }

  async salvar(chave: string, conteudo: Buffer) {
    const caminho = this.caminho(chave);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo);
  }

  async ler(chave: string) {
    try {
      return await readFile(this.caminho(chave));
    } catch {
      throw new NotFoundException('Arquivo não encontrado');
    }
  }

  async apagar(chave: string) {
    await rm(this.caminho(chave), { force: true });
  }

  /** Nunca deixa a chave sair da pasta raiz (ex.: "publico/../../.env"). */
  private caminho(chave: string) {
    if (!/^(publico|privado)\/[a-z0-9/_-]+\.[a-z0-9]+$/.test(chave) || chave.includes('..')) {
      throw new NotFoundException('Arquivo não encontrado');
    }
    const c = resolve(join(this.raiz, chave));
    if (!c.startsWith(this.raiz + sep)) throw new NotFoundException('Arquivo não encontrado');
    return c;
  }
}
