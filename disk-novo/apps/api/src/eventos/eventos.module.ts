import { Module } from '@nestjs/common';
import { EventosController } from './eventos.controller';
import { EventosService } from './eventos.service';
import { EventoArquivosService } from './evento-arquivos.service';

@Module({
  controllers: [EventosController],
  providers: [EventosService, EventoArquivosService],
  exports: [EventosService],
})
export class EventosModule {}
