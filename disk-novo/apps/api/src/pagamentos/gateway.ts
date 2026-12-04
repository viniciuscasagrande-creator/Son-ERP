/**
 * Contrato com o gateway de pagamento (PIX e cartão do site). Cada provedor real
 * (Mercado Pago, Pagar.me, Asaas...) é uma classe que implementa isto; a escolha vem de
 * `PAGAMENTO_GATEWAY` no .env. Em desenvolvimento usa-se o `simulado`.
 */
export interface DadosCobranca {
  pedidoCodigo: string;
  valor: number; // centavos
  metodo: 'PIX' | 'CARTAO';
  parcelas: number;
  descricao: string;
  expiraEm: Date;
  cliente: { nome: string; email: string | null; cpf: string | null };
  /** Cartão: token gerado no navegador pelo script do gateway (o número do cartão nunca passa por aqui). */
  cartaoToken?: string;
}

export type StatusCobranca = 'PENDENTE' | 'PAGO' | 'RECUSADO' | 'CANCELADO' | 'ESTORNADO';

export interface ResultadoCobranca {
  codigoTransacao: string;
  status: StatusCobranca;
  /** O que o site mostra ao cliente: PIX copia e cola, validade, motivo da recusa... */
  dados: Record<string, unknown>;
}

export interface AvisoGateway {
  codigoTransacao: string;
  status: StatusCobranca;
}

export abstract class Gateway {
  abstract readonly nome: string;
  abstract criarCobranca(d: DadosCobranca): Promise<ResultadoCobranca>;
  /** Confere a assinatura do webhook e traduz o aviso. Devolve null se não for um aviso válido. */
  abstract lerWebhook(cabecalhos: Record<string, string | string[] | undefined>, corpoBruto: Buffer): AvisoGateway | null;
  /** Estorno de um pagamento já confirmado (cancelamento de pedido pago no site). */
  abstract estornar(codigoTransacao: string, valor: number): Promise<void>;
}
