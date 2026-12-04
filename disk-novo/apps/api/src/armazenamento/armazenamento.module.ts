import { Global, Module } from '@nestjs/common';
import { ArmazenamentoService } from './armazenamento.service';
import { ArquivosController } from './arquivos.controller';

@Global()
@Module({
  controllers: [ArquivosController],
  providers: [ArmazenamentoService],
  exports: [ArmazenamentoService],
})
export class ArmazenamentoModule {}
