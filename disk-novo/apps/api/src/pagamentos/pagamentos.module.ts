import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Gateway } from './gateway';
import { GatewaySimulado } from './simulado.gateway';

/** Fornece o `Gateway` escolhido em `PAGAMENTO_GATEWAY` (hoje só `simulado`; os reais entram aqui). */
@Global()
@Module({
  providers: [
    {
      provide: Gateway,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nome = config.get('PAGAMENTO_GATEWAY', 'simulado');
        if (nome === 'simulado') {
          if (config.get('NODE_ENV') === 'production') throw new Error('PAGAMENTO_GATEWAY=simulado não pode rodar em produção');
          return new GatewaySimulado(config.get('PAGAMENTO_WEBHOOK_SEGREDO', 'segredo-do-simulador'));
        }
        throw new Error(`Gateway de pagamento desconhecido: ${nome}`);
      },
    },
  ],
  exports: [Gateway],
})
export class PagamentosModule {}
