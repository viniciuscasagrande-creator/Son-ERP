import type { ConfigService } from '@nestjs/config';

/**
 * O gateway simulado (e as rotas que "pagam" uma cobrança) só valem fora de produção. Exceção: um ambiente de
 * testes hospedado (na Vercel o NODE_ENV é sempre production) com PAGAMENTO_SIMULADO_LIBERADO=1.
 * Nunca ligue isso no ambiente que vende de verdade.
 */
export const simuladorLiberado = (config: ConfigService) =>
  config.get('NODE_ENV') !== 'production' || config.get('PAGAMENTO_SIMULADO_LIBERADO') === '1';
