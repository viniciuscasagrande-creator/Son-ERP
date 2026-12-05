// Testes obrigatórios do plano: borderô. Rode com `pnpm --filter @disk/shared test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularBordero, custoPagamentos } from '../bordero';

const semCustos = { issPercentual: 0, taxaCredito: 0, taxaDebito: 0, taxaPix: 0 };

test('sem taxas nem despesas: repasse = ingressos', () => {
  const r = calcularBordero({
    itens: [{ quantidade: 3, valorUnitario: 5000, taxaUnitaria: 0, comissaoUnitaria: 0, taxaPorDentro: false }],
    pagamentos: [{ tipo: 'DINHEIRO', valor: 15000 }],
    descontos: 0,
    despesas: 0,
    config: semCustos,
  });
  assert.equal(r.quantidade, 3);
  assert.equal(r.ingressos, 15000);
  assert.equal(r.repasse, 15000);
});

test('taxa de conveniência por fora não entra no repasse; comissão sai', () => {
  // 2 × R$ 50 + taxa R$ 6 (comissão 10% = R$ 5 cada)
  const r = calcularBordero({
    itens: [{ quantidade: 2, valorUnitario: 5000, taxaUnitaria: 600, comissaoUnitaria: 500, taxaPorDentro: false }],
    pagamentos: [{ tipo: 'DINHEIRO', valor: 11200 }],
    descontos: 0,
    despesas: 0,
    config: semCustos,
  });
  assert.deepEqual([r.ingressos, r.taxasConveniencia, r.comissao, r.repasse], [10000, 1200, 1000, 9000]);
});

test('taxa por dentro: o produtor recebe preço − taxa', () => {
  const r = calcularBordero({
    itens: [{ quantidade: 1, valorUnitario: 5000, taxaUnitaria: 600, comissaoUnitaria: 0, taxaPorDentro: true }],
    pagamentos: [{ tipo: 'PIX', valor: 5000 }],
    descontos: 0,
    despesas: 0,
    config: semCustos,
  });
  assert.deepEqual([r.ingressos, r.taxasConveniencia, r.repasse], [4400, 600, 4400]);
});

test('ISS, desconto e despesas saem do repasse', () => {
  const r = calcularBordero({
    itens: [{ quantidade: 10, valorUnitario: 10000, taxaUnitaria: 0, comissaoUnitaria: 0, taxaPorDentro: false }],
    pagamentos: [{ tipo: 'DINHEIRO', valor: 95000 }],
    descontos: 5000,
    despesas: 20000,
    config: { ...semCustos, issPercentual: 500 },
  });
  // líquido 95.000; ISS 5% = 4.750; repasse = 95.000 − 4.750 − 20.000
  assert.deepEqual([r.liquidoIngressos, r.impostos, r.repasse], [95000, 4750, 70250]);
});

test('custo do cartão só sobre a parte do produtor', () => {
  // recebido R$ 112 no crédito, R$ 100 é do produtor; taxa 3% → 3% de R$ 100 = R$ 3
  assert.equal(custoPagamentos([{ tipo: 'CREDITO', valor: 11200 }], { ...semCustos, taxaCredito: 300 }, 10000), 300);
  // dinheiro e voucher não têm custo
  assert.equal(custoPagamentos([{ tipo: 'DINHEIRO', valor: 10000 }], { ...semCustos, taxaCredito: 300 }, 10000), 0);
  // nada recebido → sem custo
  assert.equal(custoPagamentos([], { ...semCustos, taxaCredito: 300 }, 10000), 0);
});

test('custo por tipo de pagamento, separado', () => {
  const cfg = { issPercentual: 0, taxaCredito: 400, taxaDebito: 200, taxaPix: 100 };
  const c = custoPagamentos(
    [
      { tipo: 'CREDITO', valor: 10000 },
      { tipo: 'CREDITO', valor: 10000 },
      { tipo: 'DEBITO', valor: 10000 },
      { tipo: 'PIX', valor: 10000 },
    ],
    cfg,
    40000,
  );
  assert.equal(c, 800 + 200 + 100);
});

test('despesas maiores que o líquido: repasse negativo (produtor deve)', () => {
  const r = calcularBordero({
    itens: [{ quantidade: 1, valorUnitario: 1000, taxaUnitaria: 0, comissaoUnitaria: 0, taxaPorDentro: false }],
    pagamentos: [{ tipo: 'DINHEIRO', valor: 1000 }],
    descontos: 0,
    despesas: 5000,
    config: semCustos,
  });
  assert.equal(r.repasse, -4000);
});
