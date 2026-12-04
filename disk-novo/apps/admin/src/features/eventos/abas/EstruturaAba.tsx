import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  dinheiroParaCampo,
  formatarDinheiro,
  formatarPercentual,
  lerDinheiro,
  lerPercentual,
  precoPelaInteira,
  TipoModalidadeRotulo,
  type TipoTaxa,
} from '@disk/shared';
import { api } from '../../../lib/api';
import { Botao, Campo, MensagemErro, Modal, Selecao } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import { Marcar, Secao } from './comum';
import { useAlterarEstrutura, useEstrutura, usePodeNaEstrutura } from '../estrutura/useEstrutura';
import { emOrdemDeArvore, type Area, type Estrutura, type LinhaPreco } from '../estrutura/tipos';

const MAX_NIVEIS = 3;
const numero = (n: number) => n.toLocaleString('pt-BR');

export function EstruturaAba({ evento: e }: AbaEventoProps) {
  const estrutura = useEstrutura(e.id);
  const pode = usePodeNaEstrutura(e);
  const alterar = useAlterarEstrutura(e.id);
  const [selecionada, setSelecionada] = useState<number | null>(null);
  const [nova, setNova] = useState<{ paiId: number | null } | null>(null);
  const est = estrutura.data;
  const area = est?.areas.find((a) => a.id === selecionada) ?? null;

  if (!est) return <MensagemErro erro={estrutura.error} />;
  const arvore = emOrdemDeArvore(est.areas);

  const mover = (a: Area, passo: number) => {
    const irmas = est.areas.filter((x) => x.paiId === a.paiId).map((x) => x.id);
    const de = irmas.indexOf(a.id);
    const para = de + passo;
    if (para < 0 || para >= irmas.length) return;
    [irmas[de], irmas[para]] = [irmas[para], irmas[de]];
    alterar.mutate({ caminho: '/areas/ordem', metodo: 'PUT', corpo: { ids: irmas } });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <span>
          Ingressos: <strong>{numero(est.total.inicial)}</strong>
        </span>
        <span>
          Livres: <strong>{numero(est.total.disponivel)}</strong>
        </span>
        {e.formaVenda === 'LUGAR_MARCADO' && (
          <span className="text-suave">Lugar marcado: o mapa de lugares entra na fase 5b.</span>
        )}
        {pode.areas && (
          <Botao type="button" className="ml-auto" onClick={() => setNova({ paiId: null })}>
            Nova área
          </Botao>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <section className="rounded border bg-superficie">
          <h2 className="border-b px-3 py-2 text-sm font-medium">Áreas</h2>
          {arvore.length === 0 && (
            <p className="p-3 text-sm text-suave">
              Nenhuma área. Crie os setores (ex.: Pista, Camarote) e, dentro deles, os lotes.
            </p>
          )}
          <ul className="py-1">
            {arvore.map(({ area: a, nivel }) => {
              const irmas = est.areas.filter((x) => x.paiId === a.paiId);
              const pos = irmas.findIndex((x) => x.id === a.id);
              return (
                <li key={a.id}>
                  <div
                    className={`group flex items-center gap-2 px-3 py-1.5 text-sm ${selecionada === a.id ? 'bg-realce' : 'hover:bg-realce'}`}
                    style={{ paddingLeft: `${0.75 + nivel * 1.25}rem` }}
                  >
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => setSelecionada(a.id)}>
                      <span
                        className={`h-3 w-3 shrink-0 rounded-sm ${a.cor ? '' : 'invisible'}`}
                        style={a.cor ? { backgroundColor: a.cor } : undefined}
                      />
                      <span className={`truncate ${a.folha ? '' : 'font-medium'} ${a.bloqueada ? 'text-fraco line-through' : ''}`}>{a.nome}</span>
                      <span className="ml-auto shrink-0 text-xs text-suave tabular-nums">
                        {numero(a.total.disponivel)}/{numero(a.total.inicial)}
                      </span>
                    </button>
                    {pode.areas && (
                      <span className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100">
                        <Seta titulo="Subir" desabilitado={pos === 0 || alterar.isPending} aoClicar={() => mover(a, -1)}>↑</Seta>
                        <Seta titulo="Descer" desabilitado={pos === irmas.length - 1 || alterar.isPending} aoClicar={() => mover(a, 1)}>↓</Seta>
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="border-t px-3 py-2 text-xs text-suave">
            Livres / total. Riscada = bloqueada. Só as áreas sem subáreas são vendidas.
          </p>
        </section>

        {area ? (
          <FormArea
            key={`${area.id}-${JSON.stringify(area)}`}
            estrutura={est}
            area={area}
            eventoId={e.id}
            pode={pode}
            aoCriarSubarea={() => setNova({ paiId: area.id })}
            aoRemover={() => setSelecionada(area.paiId)}
          />
        ) : (
          <p className="rounded border border-dashed p-6 text-sm text-suave">
            Selecione uma área para ver e editar quantidade, preços por modalidade e taxas por ponto de venda.
          </p>
        )}
      </div>

      <MensagemErro erro={alterar.error} />
      <TabelaPrecos eventoId={e.id} estrutura={est} />

      {nova && (
        <NovaArea
          estrutura={est}
          eventoId={e.id}
          paiInicial={nova.paiId}
          aoFechar={() => setNova(null)}
          aoCriar={(id) => {
            setSelecionada(id);
            setNova(null);
          }}
        />
      )}
    </div>
  );
}

function Seta({ titulo, desabilitado, aoClicar, children }: { titulo: string; desabilitado: boolean; aoClicar: () => void; children: string }) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      disabled={desabilitado}
      onClick={aoClicar}
      className="h-5 w-5 rounded border text-xs leading-none text-suave hover:bg-superficie hover:text-texto disabled:opacity-30"
    >
      {children}
    </button>
  );
}

/** Áreas que podem receber subáreas: até o 2º nível, sem quantidade nem preço próprios (ou já com subáreas). */
function paisPossiveis(est: Estrutura, propria?: Area) {
  const descendentes = new Set<number>();
  if (propria) {
    const marcar = (id: number) => est.areas.filter((a) => a.paiId === id).forEach((f) => (descendentes.add(f.id), marcar(f.id)));
    descendentes.add(propria.id);
    marcar(propria.id);
  }
  return emOrdemDeArvore(est.areas).filter(
    ({ area: a, nivel }) =>
      !descendentes.has(a.id) && nivel < MAX_NIVEIS - 1 && (!a.folha || (a.quantidadeInicial === 0 && a.precos.length === 0)),
  );
}

function NovaArea({
  estrutura: est,
  eventoId,
  paiInicial,
  aoFechar,
  aoCriar,
}: {
  estrutura: Estrutura;
  eventoId: number;
  paiInicial: number | null;
  aoFechar: () => void;
  aoCriar: (id: number) => void;
}) {
  const alterar = useAlterarEstrutura(eventoId);
  const [form, setForm] = useState({ nome: '', paiId: paiInicial ?? 0, quantidade: '', cor: '' });
  const pais = paisPossiveis(est);
  return (
    <Modal titulo="Nova área" aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          alterar.mutate(
            {
              caminho: '/areas',
              metodo: 'POST',
              corpo: { nome: form.nome, paiId: form.paiId || undefined, quantidadeInicial: Number(form.quantidade) || 0, cor: form.cor || undefined },
            },
            {
              onSuccess: (nova) => {
                const ids = new Set(est.areas.map((a) => a.id));
                aoCriar(nova.areas.find((a) => !ids.has(a.id))?.id ?? 0);
              },
            },
          );
        }}
      >
        <Campo label="Nome" value={form.nome} onChange={(ev) => setForm({ ...form, nome: ev.target.value })} placeholder="Ex.: Pista, Camarote, 1º lote" autoFocus maxLength={120} />
        <Selecao label="Dentro de" value={form.paiId} onChange={(ev) => setForm({ ...form, paiId: Number(ev.target.value) })}>
          <option value={0}>(primeiro nível: setor)</option>
          {pais.map(({ area: a, nivel }) => (
            <option key={a.id} value={a.id}>{`${'— '.repeat(nivel)}${a.nome}`}</option>
          ))}
        </Selecao>
        <Campo
          label="Quantidade de ingressos (deixe 0 se esta área vai ter lotes dentro)"
          type="number"
          min={0}
          value={form.quantidade}
          onChange={(ev) => setForm({ ...form, quantidade: ev.target.value })}
        />
        <MensagemErro erro={alterar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={!form.nome.trim() || alterar.isPending}>Criar</Botao>
        </div>
      </form>
    </Modal>
  );
}

interface TaxaForm {
  tipo: '' | TipoTaxa;
  valor: string;
  comissao: string;
}

function FormArea({
  estrutura: est,
  area: a,
  eventoId,
  pode,
  aoCriarSubarea,
  aoRemover,
}: {
  estrutura: Estrutura;
  area: Area;
  eventoId: number;
  pode: ReturnType<typeof usePodeNaEstrutura>;
  aoCriarSubarea: () => void;
  aoRemover: () => void;
}) {
  const alterar = useAlterarEstrutura(eventoId);
  const inicial = {
    nome: a.nome,
    descricao: a.descricao ?? '',
    cor: a.cor ?? '',
    paiId: a.paiId ?? 0,
    quantidade: String(a.quantidadeInicial),
    bloqueada: a.bloqueada,
    nominal: a.nominal,
  };
  const [dados, setDados] = useState(inicial);
  const precosIniciais = Object.fromEntries(
    est.modalidades.map((m) => [m.id, dinheiroParaCampo(a.precos.find((p) => p.eventoModalidadeId === m.id)?.valor)]),
  );
  const [precos, setPrecos] = useState<Record<number, string>>(precosIniciais);
  const taxasIniciais = Object.fromEntries(
    est.pontosVenda.map((p) => {
      const t = a.taxas.find((x) => x.pontoVendaId === p.id);
      return [
        p.id,
        t
          ? { tipo: t.tipo, valor: t.tipo === 'VALOR' ? dinheiroParaCampo(t.valor) : String(t.valor / 100).replace('.', ','), comissao: String(t.comissao / 100).replace('.', ',') }
          : { tipo: '', valor: '', comissao: '' },
      ];
    }),
  ) as Record<number, TaxaForm>;
  const [taxas, setTaxas] = useState(taxasIniciais);
  const [erro, setErro] = useState('');
  const pais = paisPossiveis(est, a);
  const subareas = est.areas.filter((x) => x.paiId === a.id).length;
  const inteira = est.modalidades.find((m) => m.tipo === 'INTEIRA');

  /** Taxa herdada da área de cima mais próxima (para mostrar quando a área não tem a própria). */
  const herdada = (pontoId: number) => {
    for (let p = est.areas.find((x) => x.id === a.paiId); p; p = est.areas.find((x) => x.id === p!.paiId)) {
      const t = p.taxas.find((x) => x.pontoVendaId === pontoId);
      if (t) return `${t.tipo === 'VALOR' ? formatarDinheiro(t.valor) : formatarPercentual(t.valor)} de ${p.nome}`;
    }
    return null;
  };

  const salvar = () => {
    setErro('');
    const corpo: Record<string, unknown> = {};
    if (JSON.stringify(dados) !== JSON.stringify(inicial)) {
      Object.assign(corpo, {
        nome: dados.nome,
        descricao: dados.descricao.trim() || null,
        cor: dados.cor || null,
        paiId: dados.paiId || null,
        bloqueada: dados.bloqueada,
        nominal: dados.nominal,
        ...(a.folha ? { quantidadeInicial: Number(dados.quantidade) || 0 } : {}),
      });
    }
    if (JSON.stringify(precos) !== JSON.stringify(precosIniciais)) {
      const lista = [];
      for (const m of est.modalidades) {
        const v = lerDinheiro(precos[m.id] ?? '');
        if (v === null) continue;
        if (Number.isNaN(v)) return setErro(`Preço inválido para ${m.nome}`);
        lista.push({ modalidadeId: m.id, valor: v });
      }
      corpo.precos = lista;
    }
    if (JSON.stringify(taxas) !== JSON.stringify(taxasIniciais)) {
      const lista = [];
      for (const p of est.pontosVenda) {
        const t = taxas[p.id];
        if (!t.tipo) continue;
        const valor = t.tipo === 'VALOR' ? lerDinheiro(t.valor) : lerPercentual(t.valor);
        const comissao = lerPercentual(t.comissao) ?? 0;
        if (valor === null || Number.isNaN(valor)) return setErro(`Taxa inválida para ${p.nome}`);
        if (Number.isNaN(comissao)) return setErro(`Comissão inválida para ${p.nome}`);
        lista.push({ pontoVendaId: p.id, tipo: t.tipo, valor, comissao });
      }
      corpo.taxas = lista;
    }
    if (Object.keys(corpo).length) alterar.mutate({ caminho: `/areas/${a.id}`, metodo: 'PATCH', corpo });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar();
      }}
    >
      <Secao titulo={a.nome} dica={a.folha ? 'Área vendida: tem quantidade e preços.' : `Agrupa ${subareas} subárea(s); a quantidade é a soma delas.`}>
        <div className="grid gap-3 md:grid-cols-2">
          <Campo label="Nome" value={dados.nome} disabled={!pode.areas} maxLength={120} onChange={(ev) => setDados({ ...dados, nome: ev.target.value })} />
          <Selecao label="Dentro de" value={dados.paiId} disabled={!pode.areas} onChange={(ev) => setDados({ ...dados, paiId: Number(ev.target.value) })}>
            <option value={0}>(primeiro nível: setor)</option>
            {pais.map(({ area: p, nivel }) => (
              <option key={p.id} value={p.id}>{`${'— '.repeat(nivel)}${p.nome}`}</option>
            ))}
          </Selecao>
          {a.folha ? (
            <div className="grid grid-cols-2 gap-3">
              <Campo label="Quantidade inicial" type="number" min={0} disabled={!pode.areas} value={dados.quantidade} onChange={(ev) => setDados({ ...dados, quantidade: ev.target.value })} />
              <Campo label="Disponível" value={numero(a.quantidadeDisponivel)} disabled />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Campo label="Total (soma)" value={numero(a.total.inicial)} disabled />
              <Campo label="Livres (soma)" value={numero(a.total.disponivel)} disabled />
            </div>
          )}
          <div className="flex items-end gap-3">
            <label className="flex flex-col gap-1 text-sm">
              Cor
              <input
                type="color"
                className="h-9 w-14 cursor-pointer rounded border bg-superficie p-1 disabled:cursor-default"
                value={dados.cor || '#888888'}
                disabled={!pode.areas}
                onChange={(ev) => setDados({ ...dados, cor: ev.target.value })}
              />
            </label>
            {dados.cor && pode.areas && (
              <button type="button" className="pb-2 text-xs text-suave hover:underline" onClick={() => setDados({ ...dados, cor: '' })}>
                sem cor
              </button>
            )}
          </div>
          <div className="md:col-span-2">
            <Campo label="Descrição (aparece no site)" value={dados.descricao} disabled={!pode.areas} maxLength={500} onChange={(ev) => setDados({ ...dados, descricao: ev.target.value })} />
          </div>
          <div className="flex flex-wrap gap-x-6 md:col-span-2">
            <Marcar rotulo="Bloqueada" dica="Não vende (vale para as subáreas)" marcado={dados.bloqueada} desabilitado={!pode.areas} aoMudar={(v) => setDados({ ...dados, bloqueada: v })} />
            <Marcar rotulo="Nominal" dica="Pede o nome de quem vai usar o ingresso" marcado={dados.nominal} desabilitado={!pode.areas} aoMudar={(v) => setDados({ ...dados, nominal: v })} />
          </div>
        </div>
      </Secao>

      {a.folha && (
        <Secao titulo="Preços por modalidade" dica="Preço do ingresso, sem a taxa de conveniência. Em branco = modalidade não vendida nesta área.">
          <table className="w-full text-left text-sm">
            <thead className="text-suave">
              <tr>
                <th className="py-1 font-medium">Modalidade</th>
                <th className="py-1 font-medium">Tipo</th>
                <th className="py-1 font-medium">% da inteira</th>
                <th className="w-40 py-1 font-medium">Preço (R$)</th>
              </tr>
            </thead>
            <tbody>
              {est.modalidades.map((m) => (
                <tr key={m.id} className={`border-t ${m.habilitada ? '' : 'text-fraco'}`}>
                  <td className="py-1.5">
                    {m.nome}
                    {!m.habilitada && <span className="ml-2 text-xs">(desabilitada)</span>}
                    {m.taxaPorDentro && <span className="ml-2 text-xs text-suave">taxa por dentro</span>}
                  </td>
                  <td className="py-1.5 text-suave">{TipoModalidadeRotulo[m.tipo]}</td>
                  <td className="py-1.5 text-suave">{m.percentualPreco}%</td>
                  <td className="py-1.5">
                    <input
                      className="w-full rounded border px-2 py-1 text-right tabular-nums disabled:bg-realce"
                      inputMode="decimal"
                      placeholder="—"
                      disabled={!pode.precos}
                      value={precos[m.id] ?? ''}
                      onChange={(ev) => setPrecos({ ...precos, [m.id]: ev.target.value })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pode.precos && inteira && (
            <button
              type="button"
              className="mt-2 text-sm text-suave hover:text-texto hover:underline"
              onClick={() => {
                const base = lerDinheiro(precos[inteira.id] ?? '');
                if (!base || Number.isNaN(base)) return setErro('Informe primeiro o preço da Inteira');
                setErro('');
                setPrecos(
                  Object.fromEntries(
                    est.modalidades.map((m) => [m.id, precos[m.id] || (m.habilitada ? dinheiroParaCampo(precoPelaInteira(base, m.percentualPreco)) : '')]),
                  ),
                );
              }}
            >
              Preencher as vazias pela Inteira (usa o % de cada modalidade)
            </button>
          )}
        </Secao>
      )}

      <Secao
        titulo="Taxa de conveniência e comissão por ponto de venda"
        dica="Sem taxa própria, a área usa a da área de cima. Comissão: % da Disk sobre o valor do ingresso."
      >
        <table className="w-full text-left text-sm">
          <thead className="text-suave">
            <tr>
              <th className="py-1 font-medium">Ponto de venda</th>
              <th className="py-1 font-medium">Taxa</th>
              <th className="w-32 py-1 font-medium">Valor</th>
              <th className="w-28 py-1 font-medium">Comissão (%)</th>
            </tr>
          </thead>
          <tbody>
            {est.pontosVenda.map((p) => {
              const t = taxas[p.id];
              const her = herdada(p.id);
              return (
                <tr key={p.id} className="border-t">
                  <td className="py-1.5">{p.nome}</td>
                  <td className="py-1.5 pr-2">
                    <select
                      className="w-full rounded border bg-superficie px-2 py-1 disabled:bg-realce"
                      value={t.tipo}
                      disabled={!pode.taxas}
                      onChange={(ev) => setTaxas({ ...taxas, [p.id]: { ...t, tipo: ev.target.value as TaxaForm['tipo'] } })}
                    >
                      <option value="">{her ? `Herda (${her})` : 'Sem taxa'}</option>
                      <option value="VALOR">Valor (R$)</option>
                      <option value="PERCENTUAL">Percentual (%)</option>
                    </select>
                  </td>
                  <td className="py-1.5 pr-2">
                    {t.tipo && (
                      <input
                        className="w-full rounded border px-2 py-1 text-right tabular-nums disabled:bg-realce"
                        inputMode="decimal"
                        disabled={!pode.taxas}
                        placeholder={t.tipo === 'VALOR' ? '0,00' : '0'}
                        value={t.valor}
                        onChange={(ev) => setTaxas({ ...taxas, [p.id]: { ...t, valor: ev.target.value } })}
                      />
                    )}
                  </td>
                  <td className="py-1.5">
                    {t.tipo && (
                      <input
                        className="w-full rounded border px-2 py-1 text-right tabular-nums disabled:bg-realce"
                        inputMode="decimal"
                        disabled={!pode.taxas}
                        placeholder="0"
                        value={t.comissao}
                        onChange={(ev) => setTaxas({ ...taxas, [p.id]: { ...t, comissao: ev.target.value } })}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {est.pontosVenda.length === 0 && <p className="text-sm text-suave">Nenhum ponto de venda ligado ao evento (aba Cadastro).</p>}
      </Secao>

      {(pode.areas || pode.precos || pode.taxas) && (
        <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t bg-fundo py-3">
          <Botao disabled={alterar.isPending}>{alterar.isPending ? 'Salvando...' : 'Salvar área'}</Botao>
          {pode.areas && paisPossiveis(est).some((p) => p.area.id === a.id) && (
            <Botao type="button" variante="secundario" onClick={aoCriarSubarea}>Nova subárea</Botao>
          )}
          {pode.areas && a.folha && (
            <button
              type="button"
              className="ml-auto text-sm text-suave hover:text-perigo"
              onClick={() => {
                if (confirm(`Remover a área "${a.nome}"?`)) {
                  alterar.mutate({ caminho: `/areas/${a.id}`, metodo: 'DELETE' }, { onSuccess: aoRemover });
                }
              }}
            >
              Remover área
            </button>
          )}
          {erro && <span className="w-full text-sm text-perigo">{erro}</span>}
          <div className="w-full empty:hidden">
            <MensagemErro erro={alterar.error} />
          </div>
        </div>
      )}
    </form>
  );
}

function TabelaPrecos({ eventoId, estrutura: est }: { eventoId: number; estrutura: Estrutura }) {
  const [ponto, setPonto] = useState(est.pontosVenda[0]?.id ?? 0);
  const tabela = useQuery({
    queryKey: ['precos', eventoId, ponto],
    enabled: !!ponto,
    queryFn: () => api<{ linhas: LinhaPreco[] }>(`/eventos/${eventoId}/precos?pontoVendaId=${ponto}`),
  });
  return (
    <Secao titulo="Tabela de preços" dica="Quanto o cliente paga em cada ponto de venda, com a taxa já calculada.">
      <div className="mb-3 w-64">
        <Selecao label="Ponto de venda" value={ponto} onChange={(ev) => setPonto(Number(ev.target.value))}>
          {est.pontosVenda.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </Selecao>
      </div>
      <MensagemErro erro={tabela.error} />
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Área', 'Modalidade', 'Ingresso', 'Taxa', 'Cliente paga', 'Produtor', 'Comissão'].map((h, i) => (
                <th key={h} className={`px-3 py-2 font-medium ${i >= 2 ? 'text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {tabela.data?.linhas.map((l) => (
              <tr key={`${l.areaId}-${l.modalidadeId}`} className={`border-t ${l.vendavel ? '' : 'text-fraco'}`}>
                <td className="px-3 py-1.5">{l.area}</td>
                <td className="px-3 py-1.5">
                  {l.modalidade}
                  {!l.vendavel && <span className="ml-2 text-xs">(bloqueada)</span>}
                </td>
                <td className="px-3 py-1.5 text-right">{formatarDinheiro(l.preco)}</td>
                <td className="px-3 py-1.5 text-right" title={l.taxaDe ? `Taxa de ${l.taxaDe}${l.taxaPorDentro ? ', por dentro' : ''}` : 'Sem taxa'}>
                  {formatarDinheiro(l.taxa)}
                  {l.taxaPorDentro && l.taxa > 0 && <span className="ml-1 text-xs text-suave">(dentro)</span>}
                </td>
                <td className="px-3 py-1.5 text-right font-medium">{formatarDinheiro(l.total)}</td>
                <td className="px-3 py-1.5 text-right text-suave">{formatarDinheiro(l.ingresso)}</td>
                <td className="px-3 py-1.5 text-right text-suave">{formatarDinheiro(l.comissao)}</td>
              </tr>
            ))}
            {tabela.data?.linhas.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-suave">Nenhuma área com preço.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Secao>
  );
}
