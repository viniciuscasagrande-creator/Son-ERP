// Testes obrigatórios do plano: cálculo de preço. Rode com `pnpm --filter @disk/shared test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularPreco, precoPelaInteira } from '../preco';
import { formatarDinheiro, lerDinheiro, lerPercentual } from '../dinheiro';

test('sem taxa: total = preço', () => {
  assert.deepEqual(calcularPreco(5000, null), { preco: 5000, taxa: 0, total: 5000, ingresso: 5000, comissao: 0 });
});

test('taxa em valor, por fora', () => {
  const r = calcularPreco(5000, { tipo: 'VALOR', valor: 600, comissao: 0 });
  assert.equal(r.taxa, 600);
  assert.equal(r.total, 5600);
  assert.equal(r.ingresso, 5000);
});

test('taxa percentual, por fora, com arredondamento', () => {
  // 12,5% de R$ 33,33 = 4,16625 → R$ 4,17
  const r = calcularPreco(3333, { tipo: 'PERCENTUAL', valor: 1250, comissao: 0 });
  assert.equal(r.taxa, 417);
  assert.equal(r.total, 3750);
});

test('taxa por dentro: cliente paga o preço, produtor recebe preço - taxa', () => {
  const r = calcularPreco(5000, { tipo: 'VALOR', valor: 600, comissao: 0 }, true);
  assert.deepEqual([r.taxa, r.total, r.ingresso], [600, 5000, 4400]);
});

test('taxa por dentro nunca passa do preço', () => {
  const r = calcularPreco(500, { tipo: 'VALOR', valor: 800, comissao: 0 }, true);
  assert.deepEqual([r.taxa, r.total, r.ingresso], [500, 500, 0]);
});

test('comissão sobre o valor do ingresso', () => {
  // 10% de taxa por fora e 5% de comissão sobre R$ 80,00
  const r = calcularPreco(8000, { tipo: 'PERCENTUAL', valor: 1000, comissao: 500 });
  assert.deepEqual([r.taxa, r.total, r.ingresso, r.comissao], [800, 8800, 8000, 400]);
  // por dentro: comissão sobre o que sobra para o produtor
  const d = calcularPreco(8000, { tipo: 'VALOR', valor: 1000, comissao: 500 }, true);
  assert.deepEqual([d.ingresso, d.comissao], [7000, 350]);
});

test('ingresso gratuito (cortesia) com taxa percentual = zero', () => {
  assert.equal(calcularPreco(0, { tipo: 'PERCENTUAL', valor: 1000, comissao: 0 }).total, 0);
});

test('preço inválido', () => {
  assert.throws(() => calcularPreco(-1, null));
  assert.throws(() => calcularPreco(10.5, null));
});

test('meia pela inteira', () => {
  assert.equal(precoPelaInteira(5000, 50), 2500);
  assert.equal(precoPelaInteira(3333, 50), 1667);
});

test('ler e formatar dinheiro', () => {
  assert.equal(lerDinheiro('15'), 1500);
  assert.equal(lerDinheiro('15,5'), 1550);
  assert.equal(lerDinheiro('R$ 1.234,56'), 123456);
  assert.equal(lerDinheiro('15.50'), 1550);
  assert.equal(lerDinheiro(''), null);
  assert.ok(Number.isNaN(lerDinheiro('abc')));
  assert.ok(Number.isNaN(lerDinheiro('-5')));
  assert.equal(formatarDinheiro(123456).replace(/\s/g, ' '), 'R$ 1.234,56');
});

test('ler percentual', () => {
  assert.equal(lerPercentual('10'), 1000);
  assert.equal(lerPercentual('12,5%'), 1250);
  assert.equal(lerPercentual(''), null);
  assert.ok(Number.isNaN(lerPercentual('150')));
});
