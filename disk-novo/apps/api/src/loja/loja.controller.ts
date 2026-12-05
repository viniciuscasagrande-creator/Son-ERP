import {
  BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Publico } from '../common/decorators';
import { Gateway } from '../pagamentos/gateway';
import { GatewaySimulado } from '../pagamentos/simulado.gateway';
import { simuladorLiberado } from '../pagamentos/simulador-liberado';
import { CheckoutService } from './checkout.service';
import { ClienteAuthService } from './cliente-auth.service';
import { ClienteAtual, ClienteGuard, type ClienteReq } from './cliente.guard';
import { AvisoSimuladoDto, CadastroClienteSiteDto, CheckoutDto, LoginClienteDto, PesquisarVitrineDto } from './loja.dto';
import { VitrineService } from './vitrine.service';

/** API do site público (`/api/loja/...`). Nada aqui usa o login da equipe. */
@Publico()
@Controller('loja')
export class LojaController {
  constructor(
    private readonly vitrine: VitrineService,
    private readonly checkoutService: CheckoutService,
    private readonly auth: ClienteAuthService,
    private readonly gateway: Gateway,
    private readonly config: ConfigService,
  ) {}

  @Get('eventos')
  eventos(@Query() f: PesquisarVitrineDto) {
    return this.vitrine.eventos(f);
  }

  @Get('eventos/:slug')
  async evento(@Param('slug') slug: string) {
    // Sem relógio na Vercel: libera reservas vencidas antes de mostrar o disponível.
    await this.checkoutService.expirarSeHora();
    return this.vitrine.evento(slug);
  }

  /**
   * Cron da Vercel (vercel.json) ou de um serviço externo: devolve ao estoque as reservas vencidas.
   * Exige `Authorization: Bearer <CRON_SECRET>` (a Vercel manda esse cabeçalho sozinha quando CRON_SECRET existe).
   */
  @Get('tarefas/expirar')
  async tarefaExpirar(@Headers('authorization') auth?: string) {
    const segredo = this.config.get<string>('CRON_SECRET');
    const esperado = Buffer.from(`Bearer ${segredo ?? ''}`);
    const recebido = Buffer.from(auth ?? '');
    if (!segredo || recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) throw new ForbiddenException();
    return { expirados: await this.checkoutService.expirarVencidas() };
  }

  @Post('conta')
  cadastrar(@Body() dto: CadastroClienteSiteDto) {
    return this.auth.cadastrar(dto);
  }

  @Post('entrar')
  @HttpCode(200)
  entrar(@Body() dto: LoginClienteDto) {
    return this.auth.entrar(dto);
  }

  @Get('conta')
  @UseGuards(ClienteGuard)
  async conta(@ClienteAtual() c: ClienteReq) {
    return c;
  }

  @Get('conta/pedidos')
  @UseGuards(ClienteGuard)
  meusPedidos(@ClienteAtual() c: ClienteReq) {
    return this.checkoutService.meusPedidos(c.id);
  }

  @Get('conta/pedidos/:codigo')
  @UseGuards(ClienteGuard)
  meuPedido(@ClienteAtual() c: ClienteReq, @Param('codigo') codigo: string) {
    return this.checkoutService.meuPedido(c.id, codigo);
  }

  @Get('conta/pedidos/:codigo/ingressos.pdf')
  @UseGuards(ClienteGuard)
  async pdf(@ClienteAtual() c: ClienteReq, @Param('codigo') codigo: string, @Res() res: Response) {
    const { nome, conteudo } = await this.checkoutService.pdf(c.id, codigo);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nome}"`, 'Cache-Control': 'no-store' });
    res.send(conteudo);
  }

  @Post('checkout')
  @UseGuards(ClienteGuard)
  checkout(@ClienteAtual() c: ClienteReq, @Body() dto: CheckoutDto) {
    return this.checkoutService.checkout(c, dto);
  }

  /** Aviso do gateway. Assinatura conferida pelo próprio gateway sobre o corpo bruto. */
  @Post('pagamentos/webhook')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers() cabecalhos: Record<string, string>) {
    const aviso = req.rawBody ? this.gateway.lerWebhook(cabecalhos, req.rawBody) : null;
    if (!aviso) throw new BadRequestException('Aviso inválido');
    await this.checkoutService.aviso(aviso.codigoTransacao, aviso.status);
    return { ok: true };
  }

  /** Só com o gateway simulado e fora de produção: "paga" (ou recusa) uma cobrança pendente. */
  @Post('simulador/:codigoTransacao')
  @HttpCode(200)
  async simular(@Param('codigoTransacao') codigo: string, @Body() dto: AvisoSimuladoDto) {
    if (!(this.gateway instanceof GatewaySimulado) || !simuladorLiberado(this.config)) throw new NotFoundException();
    await this.checkoutService.aviso(codigo, dto.status);
    return { ok: true };
  }

  /** Só em testes: força a expiração das reservas vencidas sem esperar o relógio. */
  @Post('simulador-expirar')
  @HttpCode(200)
  async expirar() {
    if (!(this.gateway instanceof GatewaySimulado) || !simuladorLiberado(this.config)) throw new ForbiddenException();
    return { expirados: await this.checkoutService.expirarVencidas() };
  }
}
