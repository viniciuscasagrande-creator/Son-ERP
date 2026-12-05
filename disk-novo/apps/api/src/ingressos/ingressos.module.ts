import { Module } from '@nestjs/common';
import { EstruturaModule } from '../estrutura/estrutura.module';
import { VendasModule } from '../vendas/vendas.module';
import { PortariaController, TicketController } from './ingressos.controller';
import { TicketService } from './ticket.service';
import { ValidacaoService } from './validacao.service';

@Module({ imports: [VendasModule, EstruturaModule], controllers: [TicketController, PortariaController], providers: [TicketService, ValidacaoService] })
export class IngressosModule {}
