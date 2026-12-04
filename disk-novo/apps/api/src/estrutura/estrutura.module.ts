import { Module } from '@nestjs/common';
import { EventosModule } from '../eventos/eventos.module';
import { EstruturaController } from './estrutura.controller';
import { EstruturaService } from './estrutura.service';

@Module({ imports: [EventosModule], controllers: [EstruturaController], providers: [EstruturaService], exports: [EstruturaService] })
export class EstruturaModule {}
