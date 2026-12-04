import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Gateway, type AvisoGateway, type DadosCobranca, type ResultadoCobranca } from './gateway';

/**
 * Gateway de mentira para desenvolvimento e testes. PIX fica pendente até alguém "pagar" pelo
 * simulador (`POST /api/loja/simulador/:codigoTransacao/pagar`) ou por um webhook assinado com
 * `PAGAMENTO_WEBHOOK_SEGREDO`. Cartão aprova na hora, exceto o token `tok_recusado`.
 */
export class GatewaySimulado extends Gateway {
  readonly nome = 'simulado';

  constructor(private readonly segredo: string) {
    super();
  }

  async criarCobranca(d: DadosCobranca): Promise<ResultadoCobranca> {
    const codigoTransacao = `sim_${randomBytes(9).toString('hex')}`;
    if (d.metodo === 'PIX') {
      return {
        codigoTransacao,
        status: 'PENDENTE',
        dados: {
          pixCopiaECola: `00020126580014BR.GOV.BCB.PIX0136SIMULADO-${codigoTransacao}5204000053039865406${(d.valor / 100).toFixed(2)}5802BR5913DISK INGRESSOS6008CURITIBA62${d.pedidoCodigo}6304ABCD`,
          expiraEm: d.expiraEm.toISOString(),
        },
      };
    }
    if (!d.cartaoToken) return { codigoTransacao, status: 'RECUSADO', dados: { motivo: 'Cartão não informado' } };
    if (d.cartaoToken === 'tok_recusado') return { codigoTransacao, status: 'RECUSADO', dados: { motivo: 'Transação não autorizada pelo emissor' } };
    return { codigoTransacao, status: 'PAGO', dados: { final: d.cartaoToken.slice(-4), parcelas: d.parcelas } };
  }

  assinar(corpo: Buffer | string) {
    return createHmac('sha256', this.segredo).update(corpo).digest('hex');
  }

  lerWebhook(cabecalhos: Record<string, string | string[] | undefined>, corpoBruto: Buffer): AvisoGateway | null {
    const recebida = String(cabecalhos['x-assinatura'] ?? '');
    const esperada = this.assinar(corpoBruto);
    if (recebida.length !== esperada.length || !timingSafeEqual(Buffer.from(recebida), Buffer.from(esperada))) return null;
    try {
      const c = JSON.parse(corpoBruto.toString('utf8')) as AvisoGateway;
      if (!c.codigoTransacao || !['PAGO', 'RECUSADO', 'CANCELADO', 'ESTORNADO'].includes(c.status)) return null;
      return { codigoTransacao: c.codigoTransacao, status: c.status };
    } catch {
      return null;
    }
  }

  async estornar() {
    // No simulado o estorno é imediato.
  }
}
