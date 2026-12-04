// Valores monetários trafegam em centavos (Int); percentuais de taxa/comissão em centésimos de % (1000 = 10,00%).

/** 1500 → "R$ 15,00" */
export function formatarDinheiro(centavos: number | null | undefined) {
  if (centavos === null || centavos === undefined) return '';
  return (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** 1500 → "15,00" (para campos de digitação). */
export function dinheiroParaCampo(centavos: number | null | undefined) {
  if (centavos === null || centavos === undefined) return '';
  return (centavos / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Lê o que a pessoa digitou: "15", "15,5", "15,50", "1.234,56", "R$ 10" → centavos.
 * Vazio → null. Texto inválido ou negativo → NaN.
 */
export function lerDinheiro(texto: string): number | null {
  const t = texto.replace(/R\$|\s/g, '');
  if (!t) return null;
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(t)) return NaN;
  // "15.50" (ponto decimal) é aceito quando não parece milhar.
  const normal = /^\d+\.\d{1,2}$/.test(t) ? t : t.replace(/\./g, '').replace(',', '.');
  return Math.round(Number(normal) * 100);
}

/** 1050 → "10,5%" */
export function formatarPercentual(centesimos: number | null | undefined) {
  if (centesimos === null || centesimos === undefined) return '';
  return `${(centesimos / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

/** "10,5" ou "10,5%" → 1050. Vazio → null; inválido ou acima de 100% → NaN. */
export function lerPercentual(texto: string): number | null {
  const t = texto.replace(/%|\s/g, '');
  if (!t) return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return NaN;
  const v = Math.round(Number(t.replace(',', '.')) * 100);
  return v > 10000 ? NaN : v;
}
