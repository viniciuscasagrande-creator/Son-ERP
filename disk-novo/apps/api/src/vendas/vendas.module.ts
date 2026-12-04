import { Module } from '@nestjs/common';
import { CaixaModule } from '../caixa/caixa.module';
import { EstruturaModule } from '../estrutura/estrutura.module';
import { VendasController } from './vendas.controller';
import { VendasService } from './vendas.service';

@Module({ imports: [CaixaModule, EstruturaModule], controllers: [VendasController], providers: [VendasService], exports: [VendasService] })
export class VendasModule {}
