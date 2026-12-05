import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

/**
 * Onde ficam imagens e documentos.
 * - `ARMAZENAMENTO=local` (padrão, desenvolvimento): pasta `ARMAZENAMENTO_DIR` (padrão `apps/api/armazenamento`).
 * - `ARMAZENAMENTO=s3` (produção: Cloudflare R2, AWS S3 ou MinIO): bucket privado `S3_BUCKET`. O disco dos
 *   servidores da Vercel/Render não guarda nada entre um deploy e outro.
 *
 * Chaves começam com `publico/` (imagens do site, servidas sem login em /api/arquivos/...)
 * ou `privado/` (documentos, só baixados por rota com permissão). O bucket fica sempre privado:
 * tudo passa pela API, que decide quem pode ler.
 */
@Injectable()
export class ArmazenamentoService {
  private readonly raiz: string;
  private readonly s3: S3Client | null;
  private readonly bucket: string;

  constructor(config: ConfigService) {
    this.raiz = resolve(config.get('ARMAZENAMENTO_DIR', 'armazenamento'));
    this.bucket = config.get('S3_BUCKET', '');
    this.s3 =
      config.get('ARMAZENAMENTO', 'local') === 's3'
        ? new S3Client({
            // R2: https://<conta>.r2.cloudflarestorage.com e região "auto".
            endpoint: config.get('S3_ENDPOINT') || undefined,
            region: config.get('S3_REGIAO', 'auto'),
            forcePathStyle: true,
            credentials: { accessKeyId: config.getOrThrow('S3_ACCESS_KEY'), secretAccessKey: config.getOrThrow('S3_SECRET_KEY') },
          })
        : null;
    if (this.s3 && !this.bucket) throw new Error('ARMAZENAMENTO=s3 exige S3_BUCKET');
  }

  novaChave(area: 'publico' | 'privado', pasta: string, extensao: string) {
    return `${area}/${pasta}/${randomUUID()}.${extensao}`;
  }

  async salvar(chave: string, conteudo: Buffer) {
    this.validar(chave);
    if (this.s3) {
      await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: chave, Body: conteudo }));
      return;
    }
    const caminho = this.caminho(chave);
    await mkdir(dirname(caminho), { recursive: true });
    await writeFile(caminho, conteudo);
  }

  async ler(chave: string) {
    this.validar(chave);
    try {
      if (this.s3) {
        const r = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: chave }));
        return Buffer.from(await r.Body!.transformToByteArray());
      }
      return await readFile(this.caminho(chave));
    } catch {
      throw new NotFoundException('Arquivo não encontrado');
    }
  }

  async apagar(chave: string) {
    this.validar(chave);
    if (this.s3) {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: chave }));
      return;
    }
    await rm(this.caminho(chave), { force: true });
  }

  /** Só chaves no formato esperado (ex.: nunca "publico/../../.env"). */
  private validar(chave: string) {
    if (!/^(publico|privado)\/[a-z0-9/_-]+\.[a-z0-9]+$/.test(chave) || chave.includes('..')) {
      throw new NotFoundException('Arquivo não encontrado');
    }
  }

  /** Nunca deixa a chave sair da pasta raiz. */
  private caminho(chave: string) {
    const c = resolve(join(this.raiz, chave));
    if (!c.startsWith(this.raiz + sep)) throw new NotFoundException('Arquivo não encontrado');
    return c;
  }
}
