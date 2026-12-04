import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { compare, hash } from 'bcryptjs';
import { cpfValido, somenteDigitos } from '@disk/shared';
import { BadRequestException } from '@nestjs/common';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CadastroClienteSiteDto, LoginClienteDto } from './loja.dto';

export interface PayloadCliente {
  sub: number;
  tipo: 'cliente';
  v: number;
}

const MAX_ERROS = 5;
const BLOQUEIO_MIN = 15;

/** Conta do cliente no site. O token usa outro segredo: não serve para a API interna (e vice-versa). */
@Injectable()
export class ClienteAuthService {
  readonly segredo: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly auditoria: AuditoriaService,
    config: ConfigService,
  ) {
    this.segredo = config.get('JWT_CLIENTE_SECRET') ?? `${config.getOrThrow('JWT_SECRET')}::cliente`;
  }

  private async token(c: { id: number; versaoToken: number }) {
    const payload: PayloadCliente = { sub: c.id, tipo: 'cliente', v: c.versaoToken };
    return this.jwt.signAsync(payload, { secret: this.segredo, expiresIn: '12h' });
  }

  async verificar(token: string) {
    const p = await this.jwt.verifyAsync<PayloadCliente>(token, { secret: this.segredo });
    if (p.tipo !== 'cliente') throw new Error('tipo');
    const c = await this.prisma.cliente.findUnique({ where: { id: p.sub }, select: { id: true, nome: true, cpf: true, email: true, status: true, versaoToken: true } });
    if (!c || c.versaoToken !== p.v || c.status === 'INATIVO') throw new Error('sessao');
    return c;
  }

  /**
   * Cadastro no site. Quem já comprou no balcão (cliente sem senha) assume o cadastro se CPF e e-mail
   * baterem com o mesmo registro.
   */
  async cadastrar(dto: CadastroClienteSiteDto) {
    const cpf = somenteDigitos(dto.cpf);
    if (!cpfValido(cpf)) throw new BadRequestException('CPF inválido');
    const email = dto.email.trim().toLowerCase();
    const celular = somenteDigitos(dto.celular);
    const nome = dto.nome.trim().toUpperCase();
    const senhaHash = await hash(dto.senha, 10);
    const consentimento = dto.aceitaEmail || dto.aceitaWhatsapp ? new Date() : null;

    const existentes = await this.prisma.cliente.findMany({ where: { OR: [{ cpf }, { email }] } });
    if (existentes.some((c) => c.senhaHash)) throw new ConflictException('Já existe uma conta com este CPF ou e-mail: entre com sua senha');
    if (existentes.length) {
      const mesmo = existentes.length === 1 && existentes[0].cpf === cpf && existentes[0].email === email;
      if (!mesmo) throw new ConflictException('CPF ou e-mail já cadastrado com outros dados. Fale com o SAC para atualizar o cadastro');
      const c = await this.prisma.$transaction(async (tx) => {
        const novo = await tx.cliente.update({
          where: { id: existentes[0].id },
          data: { senhaHash, celular: celular || existentes[0].celular, aceitaEmail: !!dto.aceitaEmail, aceitaWhatsapp: !!dto.aceitaWhatsapp, consentimentoEm: consentimento },
        });
        await this.auditoria.registrar({ acao: 'CONTA_SITE', entidade: 'Cliente', entidadeId: novo.id, depois: { contaSite: 'criada' }, tx });
        return novo;
      });
      return { token: await this.token(c), cliente: this.publico(c) };
    }
    const c = await this.prisma.$transaction(async (tx) => {
      const novo = await tx.cliente.create({
        data: { nome, cpf, email, celular, senhaHash, origem: 'SITE', aceitaEmail: !!dto.aceitaEmail, aceitaWhatsapp: !!dto.aceitaWhatsapp, consentimentoEm: consentimento },
      });
      await this.auditoria.registrar({ acao: 'CRIAR', entidade: 'Cliente', entidadeId: novo.id, depois: { nome, cpf, email, celular, origem: 'SITE' }, tx });
      return novo;
    });
    return { token: await this.token(c), cliente: this.publico(c) };
  }

  async entrar(dto: LoginClienteDto) {
    const login = dto.login.trim();
    const digitos = somenteDigitos(login);
    const c = await this.prisma.cliente.findFirst({ where: login.includes('@') ? { email: login.toLowerCase() } : { cpf: digitos } });
    const falha = new UnauthorizedException('E-mail/CPF ou senha incorretos');
    if (!c?.senhaHash) throw falha;
    if (c.bloqueadoAte && c.bloqueadoAte > new Date()) {
      throw new UnauthorizedException(`Muitas tentativas. Tente de novo depois das ${c.bloqueadoAte.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}`);
    }
    if (!(await compare(dto.senha, c.senhaHash))) {
      const erros = c.tentativasLogin + 1;
      await this.prisma.cliente.update({
        where: { id: c.id },
        data: erros >= MAX_ERROS ? { tentativasLogin: 0, bloqueadoAte: new Date(Date.now() + BLOQUEIO_MIN * 60_000) } : { tentativasLogin: erros },
      });
      throw falha;
    }
    if (c.status === 'INATIVO') throw falha;
    await this.prisma.cliente.update({ where: { id: c.id }, data: { tentativasLogin: 0, bloqueadoAte: null } });
    return { token: await this.token(c), cliente: this.publico(c) };
  }

  publico(c: { id: number; nome: string; cpf: string | null; email: string | null; celular: string | null }) {
    return { id: c.id, nome: c.nome, cpf: c.cpf, email: c.email, celular: c.celular };
  }
}
