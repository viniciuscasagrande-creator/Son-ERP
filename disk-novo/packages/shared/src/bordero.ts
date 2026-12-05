import type { TipoFormaPagamento } from './enums';

// Cálculo do borderô (padrão inicial, a ajustar com o modelo do Sige):
//   ingressos (sem a taxa de conveniência, que é da Disk) − descontos = líquido dos ingressos
//   repasse = líquido − comissão − impostos (ISS) − custo dos pagamentos − despesas
// Valores em centavos; percentuais em centésimos de % (500 = 5,00%).

export interface ItemBordero {
  quantidade: number;
  valorUnitario: number;
  taxaUnitaria: number;
  comissaoUnitaria: number;
  taxaPorDentro: boolean;
}

export interface ConfigBordero {
  issPercentual: number;
  taxaCredito: number;
  taxaDebito: number;
  taxaPix: number;
}

export interface TotaisBordero {
  quantidade: number;
  ingressos: number;
  taxasConveniencia: number;
  descontos: number;
  liquidoIngressos: number;
  comissao: number;
  impostos: number;
  custosPagamento: number;
  despesas: number;
  repasse: number;
}

/** Valor do ingresso que é do produtor (com taxa por dentro, a taxa sai do preço). */
export const valorIngressoProdutor = (i: Pick<ItemBordero, 'valorUnitario' | 'taxaUnitaria' | 'taxaPorDentro'>) =>
  i.taxaPorDentro ? i.valorUnitario - i.taxaUnitaria : i.valorUnitario;

export function taxaDaForma(cfg: ConfigBordero, tipo: TipoFormaPagamento) {
  return tipo === 'CREDITO' ? cfg.taxaCredito : tipo === 'DEBITO' ? cfg.taxaDebito : tipo === 'PIX' ? cfg.taxaPix : 0;
}

/**
 * O custo da operadora incide só sobre a parte do recebido que é do produtor (proporção líquido / recebido),
 * para não cobrar dele a taxa sobre a conveniência.
 */
export function custoPagamentos(pagamentos: { tipo: TipoFormaPagamento; valor: number }[], cfg: ConfigBordero, liquidoIngressos: number) {
  const recebido = pagamentos.reduce((s, p) => s + p.valor, 0);
  if (recebido <= 0 || liquidoIngressos <= 0) return 0;
  const porTipo = new Map<TipoFormaPagamento, number>();
  for (const p of pagamentos) porTipo.set(p.tipo, (porTipo.get(p.tipo) ?? 0) + p.valor);
  let custo = 0;
  for (const [tipo, valor] of porTipo) custo += Math.round((valor * Math.min(1, liquidoIngressos / recebido) * taxaDaForma(cfg, tipo)) / 10000);
  return custo;
}

export function calcularBordero(args: {
  itens: ItemBordero[];
  pagamentos: { tipo: TipoFormaPagamento; valor: number }[];
  descontos: number;
  despesas: number;
  config: ConfigBordero;
}): TotaisBordero {
  const { itens, pagamentos, descontos, despesas, config } = args;
  const quantidade = itens.reduce((s, i) => s + i.quantidade, 0);
  const ingressos = itens.reduce((s, i) => s + valorIngressoProdutor(i) * i.quantidade, 0);
  const taxasConveniencia = itens.reduce((s, i) => s + i.taxaUnitaria * i.quantidade, 0);
  const comissao = itens.reduce((s, i) => s + i.comissaoUnitaria * i.quantidade, 0);
  const liquidoIngressos = ingressos - descontos;
  const impostos = Math.round((Math.max(0, liquidoIngressos) * config.issPercentual) / 10000);
  const custosPagamento = custoPagamentos(pagamentos, config, liquidoIngressos);
  const repasse = liquidoIngressos - comissao - impostos - custosPagamento - despesas;
  return { quantidade, ingressos, taxasConveniencia, descontos, liquidoIngressos, comissao, impostos, custosPagamento, despesas, repasse };
}
