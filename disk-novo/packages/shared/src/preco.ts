import { formatarDinheiro, formatarPercentual } from './dinheiro';

export const TipoTaxa = { VALOR: 'VALOR', PERCENTUAL: 'PERCENTUAL' } as const;
export type TipoTaxa = (typeof TipoTaxa)[keyof typeof TipoTaxa];

/** Taxa de conveniência e comissão de um ponto de venda numa área. */
export interface Taxa {
  tipo: TipoTaxa;
  /** VALOR: centavos. PERCENTUAL: centésimos de % sobre o preço do ingresso. */
  valor: number;
  /** Centésimos de % sobre o valor do ingresso que fica com o produtor. */
  comissao: number;
}

export interface PrecoCalculado {
  /** Preço do ingresso cadastrado na área para a modalidade. */
  preco: number;
  /** Taxa de conveniência (destacada). */
  taxa: number;
  /** O que o cliente paga. */
  total: number;
  /** Valor do ingresso para o produtor (antes da comissão). */
  ingresso: number;
  /** Comissão da Disk sobre o valor do ingresso. */
  comissao: number;
}

/**
 * Regra 5 do plano: preço final = preço da área para a modalidade + taxa do ponto de venda.
 * - Taxa por fora (padrão): o cliente paga preço + taxa.
 * - Taxa por dentro (modalidade marcada): a taxa já está no preço; o cliente paga o preço e
 *   o ingresso do produtor é o preço menos a taxa (a taxa nunca passa do preço).
 * Percentuais são arredondados para o centavo mais próximo.
 */
export function calcularPreco(preco: number, taxa: Taxa | null | undefined, taxaPorDentro = false): PrecoCalculado {
  if (!Number.isInteger(preco) || preco < 0) throw new Error('Preço inválido');
  let valorTaxa = 0;
  if (taxa) valorTaxa = taxa.tipo === 'VALOR' ? taxa.valor : Math.round((preco * taxa.valor) / 10000);
  if (taxaPorDentro) valorTaxa = Math.min(valorTaxa, preco);
  const ingresso = taxaPorDentro ? preco - valorTaxa : preco;
  const total = taxaPorDentro ? preco : preco + valorTaxa;
  const comissao = taxa ? Math.round((ingresso * taxa.comissao) / 10000) : 0;
  return { preco, taxa: valorTaxa, total, ingresso, comissao };
}

/** Preço de uma modalidade a partir da inteira e do % da modalidade (ex.: meia = 50%). */
export function precoPelaInteira(inteira: number, percentual: number) {
  return Math.round((inteira * percentual) / 100);
}

/** "R$ 3,00 · comissão 5%" / "10% · sem comissão" */
export function descreverTaxa(t: Taxa) {
  const valor = t.tipo === 'VALOR' ? formatarDinheiro(t.valor) : formatarPercentual(t.valor);
  return `${valor} · ${t.comissao ? `comissão ${formatarPercentual(t.comissao)}` : 'sem comissão'}`;
}
