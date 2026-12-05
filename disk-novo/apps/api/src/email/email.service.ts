import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface Email {
  para: string;
  assunto: string;
  html: string;
  anexos?: { nome: string; conteudo: Buffer; tipo: string }[];
}

/**
 * Envio de e-mail. Com `SMTP_URL` (ex.: smtps://usuario:senha@smtp.servidor.com:465) envia de verdade;
 * sem ela (desenvolvimento) grava cada mensagem como .eml em `<ARMAZENAMENTO_DIR>/emails/`.
 * Na Vercel (disco só de leitura), sem SMTP o e-mail não sai: fica só um aviso no log.
 */
@Injectable()
export class EmailService {
  private readonly log = new Logger('Email');
  private readonly transporte: Transporter;
  private readonly remetente: string;
  private readonly pastaDev: string | null;
  private readonly semEnvio: boolean;

  constructor(config: ConfigService) {
    const smtp = config.get<string>('SMTP_URL');
    this.remetente = config.get('EMAIL_REMETENTE', 'Disk Ingressos <nao-responda@diskingressos.com.br>');
    this.transporte = smtp ? createTransport(smtp) : createTransport({ streamTransport: true, buffer: true, newline: 'unix' });
    this.semEnvio = !smtp && !!process.env.VERCEL;
    this.pastaDev = smtp || this.semEnvio ? null : join(resolve(config.get('ARMAZENAMENTO_DIR', 'armazenamento')), 'emails');
  }

  async enviar(e: Email) {
    if (this.semEnvio) {
      this.log.warn(`SMTP_URL não configurado: e-mail "${e.assunto}" não enviado`);
      return;
    }
    const info = await this.transporte.sendMail({
      from: this.remetente,
      to: e.para,
      subject: e.assunto,
      html: e.html,
      attachments: e.anexos?.map((a) => ({ filename: a.nome, content: a.conteudo, contentType: a.tipo })),
    });
    if (this.pastaDev) {
      await mkdir(this.pastaDev, { recursive: true });
      const nome = `${new Date().toISOString().replace(/[:.]/g, '-')}-${e.para.replace(/[^\w.@-]/g, '_')}.eml`;
      await writeFile(join(this.pastaDev, nome), (info as unknown as { message: Buffer }).message);
      this.log.log(`E-mail (dev) gravado em emails/${nome}`);
    }
  }
}
