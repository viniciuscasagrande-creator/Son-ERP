import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { contexto } from '../common/contexto';
import { Permissao } from '../common/decorators';
import {
  CancelarCortesiaDto,
  CortesiaDto,
  DesfazerDto,
  DevolverDto,
  LerDto,
  LotesDto,
  PromotorDto,
  ReceberDto,
  SincronizarDto,
} from './ingressos.dto';
import { TicketService } from './ticket.service';
import { ValidacaoService } from './validacao.service';

const tipoTicket = (t?: string) => (t === 'PROMOTOR' ? 'PROMOTOR' : 'CORTESIA');

/** Menu Ticket: cortesias, tickets de promotor e consulta de ingresso. */
@Controller('ticket')
export class TicketController {
  constructor(
    private readonly service: TicketService,
    private readonly validacao: ValidacaoService,
  ) {}

  /** `?tipo=CORTESIA|PROMOTOR&busca=` — eventos onde o usuário pode emitir. */
  @Get('eventos')
  eventos(@Query('tipo') tipo?: string, @Query('busca') busca?: string) {
    this.exigirTipo(tipo);
    return this.service.eventos(tipoTicket(tipo), busca);
  }

  @Get('eventos/:id')
  painel(@Param('id', ParseIntPipe) id: number, @Query('tipo') tipo?: string) {
    this.exigirTipo(tipo);
    return this.service.painel(id, tipoTicket(tipo));
  }

  @Get('lotes')
  lotes(@Query() f: LotesDto) {
    this.exigirTipo(f.tipo);
    return this.service.lotes(f);
  }

  @Post('cortesias')
  @Permissao('ticket.cortesia')
  cortesia(@Body() dto: CortesiaDto) {
    return this.service.emitirCortesia(dto);
  }

  @Post('cortesias/:id/cancelar')
  @Permissao('ticket.cortesia')
  cancelarCortesia(@Param('id', ParseIntPipe) id: number, @Body() dto: CancelarCortesiaDto) {
    return this.service.cancelarCortesia(id, dto);
  }

  @Post('promotor')
  @Permissao('ticket.promotor')
  promotor(@Body() dto: PromotorDto) {
    return this.service.emitirPromotor(dto);
  }

  @Get('promotor/:id/formas-pagamento')
  @Permissao('ticket.promotor')
  formasPagamento(@Param('id', ParseIntPipe) id: number) {
    return this.service.formasPagamento(id);
  }

  @Post('promotor/:id/devolver')
  @Permissao('ticket.promotor')
  devolver(@Param('id', ParseIntPipe) id: number, @Body() dto: DevolverDto) {
    return this.service.devolver(id, dto);
  }

  @Post('promotor/:id/receber')
  @Permissao('ticket.promotor')
  receber(@Param('id', ParseIntPipe) id: number, @Body() dto: ReceberDto) {
    return this.service.receber(id, dto);
  }

  /** `?codigo=` — código do ingresso ou conteúdo do QR. */
  @Get('consulta')
  consultar(@Query('codigo') codigo = '') {
    return this.validacao.consultar(codigo);
  }

  @Post('ingressos/:id/desfazer-entrada')
  @Permissao('ticket.validar')
  desfazer(@Param('id', ParseIntPipe) id: number, @Body() dto: DesfazerDto) {
    return this.validacao.desfazer(id, dto.motivo);
  }

  /** Leituras do menu Ticket: cortesia pede `ticket.cortesia`; promotor, `ticket.promotor`. */
  private exigirTipo(tipo?: string) {
    if (tipo !== 'CORTESIA' && tipo !== 'PROMOTOR') throw new BadRequestException('Informe o tipo: CORTESIA ou PROMOTOR');
    const chave = tipo === 'CORTESIA' ? 'ticket.cortesia' : 'ticket.promotor';
    if (!contexto.atual().usuario?.permissoes.includes(chave)) throw new ForbiddenException(`Sem permissão: ${chave}`);
  }
}

/** Portaria: leitura de QR, modo offline e resumo das entradas. */
@Controller('portaria')
export class PortariaController {
  constructor(private readonly service: ValidacaoService) {}

  @Get('eventos')
  @Permissao('ticket.validar')
  eventos(@Query('passados') passados?: string) {
    return this.service.eventos(passados === 'true' || passados === '1');
  }

  @Post(':eventoId/ler')
  @Permissao('ticket.validar')
  ler(@Param('eventoId', ParseIntPipe) eventoId: number, @Body() dto: LerDto) {
    return this.service.ler(eventoId, dto.conteudo);
  }

  @Get(':eventoId/offline')
  @Permissao('ticket.validar')
  offline(@Param('eventoId', ParseIntPipe) eventoId: number) {
    return this.service.offline(eventoId);
  }

  @Post(':eventoId/sincronizar')
  @Permissao('ticket.validar')
  sincronizar(@Param('eventoId', ParseIntPipe) eventoId: number, @Body() dto: SincronizarDto) {
    return this.service.sincronizar(eventoId, dto.leituras);
  }

  @Get(':eventoId/resumo')
  @Permissao('ticket.validar')
  resumo(@Param('eventoId', ParseIntPipe) eventoId: number) {
    return this.service.resumo(eventoId);
  }
}
