import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dinheiroParaCampo, formatarCpf, formatarDinheiro, lerDinheiro, somenteDigitos } from '@disk/shared';
import { api, enviar, type Pagina } from '../../lib/api';
import { Botao, Campo, MensagemErro, Modal } from '../../components/ui';
import { dataCurta } from '../../lib/datas';
import { useCaixaAtual } from '../caixa/CaixaPage';
import type { Pedido } from '../vendas/tipos';

interface Linha {
  areaId: number;
  area: string;
  cor: string | null;
  nominal: boolean;
  disponivel: number;
  bloqueada: boolean;
  modalidadeId: number;
  modalidade: string;
  preco: number;
  taxa: number;
  total: number;
}

interface Painel {
  evento: { id: number; nome: string; dataShow: string; local: { nome: string; cidade: string; uf: string }; maxPorPedido: number | null; maxPorCpf: number | null; avisoVenda: string | null };
  linhas: Linha[];
  vendaRapida: { areaId: number; modalidadeId: number }[];
  formasPagamento: { id: number; nome: string; tipo: string }[];
  cotas: { modalidadeId: number; modalidade: string; limite: number; restante: number }[];
}

interface ItemCarrinho {
  chave: string;
  linha: Linha;
  quantidade: number;
  titulares: { nome: string; cpf: string }[];
}

interface PagamentoForm {
  formaPagamentoId: number;
  valor: string;
  recebido: string;
}

const chave = (l: { areaId: number; modalidadeId: number }) => `${l.areaId}-${l.modalidadeId}`;
const hora = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function BilheteriaPage() {
  const caixa = useCaixaAtual();
  const [params, setParams] = useSearchParams();
  const eventoId = Number(params.get('evento')) || null;

  if (caixa.isPending) return null;
  if (!caixa.data) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Bilheteria</h1>
        <p className="mt-2 text-suave">
          Abra o caixa para começar a vender.{' '}
          <Link to="/caixa" className="text-texto underline">Ir para o Caixa</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">Bilheteria</h1>
        <span className="text-sm text-suave">
          Caixa {caixa.data.id} · {caixa.data.pontoVenda.nome}
        </span>
        {eventoId && (
          <button type="button" className="ml-auto text-sm text-suave hover:underline" onClick={() => setParams({})}>
            ‹ Trocar evento
          </button>
        )}
      </div>
      {eventoId ? <Venda key={eventoId} eventoId={eventoId} /> : <EscolherEvento aoEscolher={(id) => setParams({ evento: String(id) })} />}
    </div>
  );
}

function EscolherEvento({ aoEscolher }: { aoEscolher: (id: number) => void }) {
  const [busca, setBusca] = useState('');
  const lista = useQuery({
    queryKey: ['bilheteria', 'eventos', busca],
    queryFn: () => api<{ eventos: { id: number; nome: string; dataShow: string; local: { nome: string; cidade: string; uf: string } }[] }>(`/bilheteria/eventos?busca=${encodeURIComponent(busca)}`),
  });
  return (
    <section className="flex flex-col gap-3">
      <div className="w-80">
        <Campo label="Procurar evento" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
      </div>
      <MensagemErro erro={lista.error} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {lista.data?.eventos.map((ev) => (
          <button key={ev.id} type="button" onClick={() => aoEscolher(ev.id)} className="rounded border bg-superficie p-4 text-left hover:bg-realce">
            <p className="font-medium">{ev.nome}</p>
            <p className="mt-1 text-sm text-suave">
              {dataCurta(ev.dataShow)} {hora(ev.dataShow)} · {ev.local.nome} ({ev.local.cidade}/{ev.local.uf})
            </p>
          </button>
        ))}
      </div>
      {lista.data?.eventos.length === 0 && (
        <p className="text-sm text-suave">Nenhum evento à venda neste ponto de venda agora (confira status, início das vendas e pontos de venda do evento).</p>
      )}
    </section>
  );
}

function Venda({ eventoId }: { eventoId: number }) {
  const qc = useQueryClient();
  const painel = useQuery({ queryKey: ['bilheteria', 'painel', eventoId], queryFn: () => api<Painel>(`/bilheteria/eventos/${eventoId}`) });
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([]);
  const [cpf, setCpf] = useState('');
  const [pagamentos, setPagamentos] = useState<PagamentoForm[]>([]);
  const [concluido, setConcluido] = useState<Pedido | null>(null);
  const [erro, setErro] = useState('');

  const p = painel.data;
  const total = carrinho.reduce((s, i) => s + i.linha.total * i.quantidade, 0);
  const quantidade = carrinho.reduce((s, i) => s + i.quantidade, 0);
  const cpfDigitos = somenteDigitos(cpf);
  const cliente = useQuery({
    queryKey: ['bilheteria', 'cliente', cpfDigitos],
    enabled: cpfDigitos.length === 11,
    queryFn: async () => (await api<Pagina<{ id: number; nome: string; status: string }>>(`/clientes?documento=${cpfDigitos}&pageSize=1`)).itens[0] ?? null,
  });

  // Uma forma de pagamento só: o valor acompanha o total automaticamente.
  useEffect(() => {
    if (!p) return;
    setPagamentos((atual) => {
      if (atual.length === 0) return p.formasPagamento.length ? [{ formaPagamentoId: p.formasPagamento[0].id, valor: dinheiroParaCampo(total), recebido: '' }] : [];
      if (atual.length === 1) return [{ ...atual[0], valor: dinheiroParaCampo(total) }];
      return atual;
    });
  }, [total, p]);

  const adicionar = (l: Linha, n = 1) => {
    setErro('');
    setCarrinho((c) => {
      const existente = c.find((i) => i.chave === chave(l));
      if (existente) return c.map((i) => (i === existente ? ajustar(i, i.quantidade + n) : i)).filter((i) => i.quantidade > 0);
      return n > 0 ? [...c, ajustar({ chave: chave(l), linha: l, quantidade: 0, titulares: [] }, n)] : c;
    });
  };
  const ajustar = (i: ItemCarrinho, q: number): ItemCarrinho => {
    const quantidadeFinal = Math.max(0, Math.min(q, i.linha.disponivel));
    const titulares = Array.from({ length: i.linha.nominal ? quantidadeFinal : 0 }, (_, x) => i.titulares[x] ?? { nome: '', cpf: '' });
    return { ...i, quantidade: quantidadeFinal, titulares };
  };

  const pagos = pagamentos.reduce((s, x) => s + (lerDinheiro(x.valor) || 0), 0);
  const formaDe = (id: number) => p?.formasPagamento.find((f) => f.id === id);
  const troco = pagamentos.reduce((s, x) => {
    const recebido = lerDinheiro(x.recebido);
    return formaDe(x.formaPagamentoId)?.tipo === 'DINHEIRO' && recebido ? s + Math.max(0, recebido - (lerDinheiro(x.valor) || 0)) : s;
  }, 0);

  const vender = useMutation({
    mutationFn: () =>
      enviar<Pedido>('/bilheteria/vender', 'POST', {
        eventoId,
        clienteId: cliente.data?.id,
        itens: carrinho.map((i) => ({
          areaId: i.linha.areaId,
          modalidadeId: i.linha.modalidadeId,
          quantidade: i.quantidade,
          titulares: i.titulares.length ? i.titulares.map((t) => ({ nome: t.nome, cpf: t.cpf || undefined })) : undefined,
        })),
        pagamentos:
          total === 0
            ? []
            : pagamentos.map((x) => ({
                formaPagamentoId: x.formaPagamentoId,
                valor: lerDinheiro(x.valor),
                valorRecebido: formaDe(x.formaPagamentoId)?.tipo === 'DINHEIRO' && x.recebido ? lerDinheiro(x.recebido) : undefined,
              })),
      }),
    onSuccess: (pedido) => {
      setConcluido(pedido);
      qc.invalidateQueries({ queryKey: ['bilheteria', 'painel', eventoId] });
      qc.invalidateQueries({ queryKey: ['caixa'] });
    },
  });

  const rapida = useMemo(
    () => (p ? p.vendaRapida.map((v) => p.linhas.find((l) => chave(l) === chave(v))).filter((l): l is Linha => !!l) : []),
    [p],
  );

  if (!p) return <MensagemErro erro={painel.error} />;
  const noCarrinho = (l: Linha) => carrinho.find((i) => i.chave === chave(l))?.quantidade ?? 0;
  const pode = (l: Linha) => !l.bloqueada && l.disponivel > noCarrinho(l);

  const finalizar = () => {
    setErro('');
    if (p.evento.maxPorPedido && quantidade > p.evento.maxPorPedido) return setErro(`Máximo de ${p.evento.maxPorPedido} ingressos por pedido`);
    if (carrinho.some((i) => i.titulares.some((t) => !t.nome.trim()))) return setErro('Informe o nome de cada titular nas áreas nominais');
    if (total > 0 && pagos !== total) return setErro(`Os pagamentos somam ${formatarDinheiro(pagos)}; o total é ${formatarDinheiro(total)}`);
    vender.mutate();
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_400px]">
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-lg font-medium">{p.evento.nome}</p>
          <p className="text-sm text-suave">
            {dataCurta(p.evento.dataShow)} {hora(p.evento.dataShow)} · {p.evento.local.nome} ({p.evento.local.cidade}/{p.evento.local.uf})
            {p.evento.maxPorPedido ? ` · máx. ${p.evento.maxPorPedido} por pedido` : ''}
            {p.evento.maxPorCpf ? ` · máx. ${p.evento.maxPorCpf} por CPF` : ''}
          </p>
          {p.evento.avisoVenda && <p className="mt-2 rounded bg-aviso-fundo px-3 py-2 text-sm text-aviso">{p.evento.avisoVenda}</p>}
        </div>

        {rapida.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-medium text-suave">Venda rápida</h2>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3 2xl:grid-cols-4">
              {rapida.map((l) => (
                <button
                  key={chave(l)}
                  type="button"
                  disabled={!pode(l)}
                  onClick={() => adicionar(l)}
                  className="rounded border border-l-4 bg-superficie p-3 text-left hover:bg-realce disabled:opacity-40"
                  style={l.cor ? { borderLeftColor: l.cor } : undefined}
                >
                  <span className="block truncate font-medium">{l.area.split(' > ').pop()}</span>
                  <span className="block text-sm text-suave">{l.modalidade}</span>
                  <span className="mt-1 flex items-baseline justify-between">
                    <span className="text-lg font-semibold tabular-nums">{formatarDinheiro(l.total)}</span>
                    <span className="text-xs text-suave tabular-nums">{l.bloqueada ? 'bloqueada' : l.disponivel === 0 ? 'esgotado' : `${l.disponivel} livres`}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                <th className="px-3 py-2 font-medium">Área</th>
                <th className="px-3 py-2 font-medium">Modalidade</th>
                <th className="px-3 py-2 text-right font-medium">Preço</th>
                <th className="px-3 py-2 text-right font-medium">Livres</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {p.linhas.map((l) => (
                <tr key={chave(l)} className={`border-t ${l.bloqueada || l.disponivel === 0 ? 'text-fraco' : ''}`}>
                  <td className="px-3 py-1.5">
                    <span className="inline-flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-sm ${l.cor ? '' : 'invisible'}`} style={l.cor ? { backgroundColor: l.cor } : undefined} />
                      {l.area}
                      {l.nominal && <span className="text-xs text-suave">nominal</span>}
                    </span>
                  </td>
                  <td className="px-3 py-1.5">{l.modalidade}</td>
                  <td className="px-3 py-1.5 text-right" title={l.taxa ? `${formatarDinheiro(l.preco)} + taxa ${formatarDinheiro(l.taxa)}` : undefined}>
                    {formatarDinheiro(l.total)}
                  </td>
                  <td className="px-3 py-1.5 text-right">{l.bloqueada ? 'bloqueada' : l.disponivel}</td>
                  <td className="px-3 py-1.5 text-right">
                    <button type="button" disabled={!pode(l)} onClick={() => adicionar(l)} className="rounded border px-2.5 py-0.5 hover:bg-realce disabled:opacity-30">
                      + 1
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {p.cotas.length > 0 && (
            <p className="border-t px-3 py-2 text-xs text-suave">
              Cotas de meia: {p.cotas.map((c) => `${c.modalidade} ${c.restante} de ${c.limite}`).join(' · ')}
            </p>
          )}
        </section>
      </div>

      <aside className="sticky top-4 flex flex-col gap-3 rounded border bg-superficie p-4">
        <h2 className="font-medium">Pedido</h2>
        {carrinho.length === 0 && <p className="text-sm text-suave">Clique nos botões para adicionar ingressos.</p>}
        <ul className="flex flex-col divide-y">
          {carrinho.map((i) => (
            <li key={i.chave} className="py-2 text-sm">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{i.linha.area.split(' > ').pop()} · {i.linha.modalidade}</p>
                  <p className="text-xs text-suave tabular-nums">{formatarDinheiro(i.linha.total)} cada</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" className="h-7 w-7 rounded border hover:bg-realce" onClick={() => adicionar(i.linha, -1)} aria-label="Menos um">−</button>
                  <span className="w-7 text-center tabular-nums">{i.quantidade}</span>
                  <button type="button" className="h-7 w-7 rounded border hover:bg-realce disabled:opacity-30" disabled={!pode(i.linha)} onClick={() => adicionar(i.linha)} aria-label="Mais um">+</button>
                </div>
                <span className="w-24 text-right font-medium tabular-nums">{formatarDinheiro(i.linha.total * i.quantidade)}</span>
              </div>
              {i.titulares.map((t, x) => (
                <div key={x} className="mt-1.5 grid grid-cols-[1fr_8.5rem] gap-1.5">
                  <input
                    className="rounded border px-2 py-1"
                    placeholder={`Titular ${x + 1} (nome)`}
                    value={t.nome}
                    onChange={(e) =>
                      setCarrinho((c) => c.map((y) => (y === i ? { ...y, titulares: y.titulares.map((z, w) => (w === x ? { ...z, nome: e.target.value } : z)) } : y)))
                    }
                  />
                  <input
                    className="rounded border px-2 py-1"
                    placeholder="CPF (opcional)"
                    value={t.cpf}
                    onChange={(e) =>
                      setCarrinho((c) => c.map((y) => (y === i ? { ...y, titulares: y.titulares.map((z, w) => (w === x ? { ...z, cpf: formatarCpf(e.target.value) } : z)) } : y)))
                    }
                  />
                </div>
              ))}
            </li>
          ))}
        </ul>

        <div className="flex items-baseline justify-between border-t pt-3">
          <span className="text-sm text-suave">{quantidade} ingresso(s)</span>
          <span className="text-2xl font-semibold tabular-nums">{formatarDinheiro(total)}</span>
        </div>

        <div className="flex flex-col gap-1">
          <Campo label="CPF do cliente (opcional)" value={cpf} inputMode="numeric" onChange={(e) => setCpf(formatarCpf(e.target.value))} />
          {cpfDigitos.length === 11 && cliente.isSuccess && (
            <p className={`text-xs ${cliente.data ? (cliente.data.status === 'BLOQUEADO' ? 'text-perigo' : 'text-sucesso') : 'text-suave'}`}>
              {cliente.data ? `${cliente.data.nome}${cliente.data.status === 'BLOQUEADO' ? ' (bloqueado)' : ''}` : 'CPF sem cadastro: a venda sai sem cliente.'}
            </p>
          )}
        </div>

        {total > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm">Pagamento</p>
            {pagamentos.map((x, idx) => {
              const dinheiro = formaDe(x.formaPagamentoId)?.tipo === 'DINHEIRO';
              const set = (mudar: Partial<PagamentoForm>) => setPagamentos(pagamentos.map((y, w) => (w === idx ? { ...y, ...mudar } : y)));
              return (
                <div key={idx} className="grid grid-cols-[1fr_6.5rem_auto] items-center gap-1.5">
                  <select className="rounded border bg-superficie px-2 py-1.5 text-sm" value={x.formaPagamentoId} onChange={(e) => set({ formaPagamentoId: Number(e.target.value) })}>
                    {p.formasPagamento.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                  </select>
                  <input className="rounded border px-2 py-1.5 text-right text-sm tabular-nums" inputMode="decimal" value={x.valor} onChange={(e) => set({ valor: e.target.value })} />
                  {pagamentos.length > 1 ? (
                    <button type="button" className="px-1 text-suave hover:text-perigo" onClick={() => setPagamentos(pagamentos.filter((_, w) => w !== idx))} aria-label="Remover pagamento">×</button>
                  ) : (
                    <span />
                  )}
                  {dinheiro && (
                    <input
                      className="col-span-2 rounded border px-2 py-1.5 text-sm"
                      inputMode="decimal"
                      placeholder="Valor recebido (para o troco)"
                      value={x.recebido}
                      onChange={(e) => set({ recebido: e.target.value })}
                    />
                  )}
                </div>
              );
            })}
            <div className="flex items-center justify-between text-sm">
              <button
                type="button"
                className="text-suave hover:underline"
                onClick={() => setPagamentos([...pagamentos, { formaPagamentoId: p.formasPagamento[0]?.id ?? 0, valor: dinheiroParaCampo(Math.max(0, total - pagos)), recebido: '' }])}
              >
                + Dividir em outra forma
              </button>
              {pagos !== total && <span className="text-aviso tabular-nums">Falta {formatarDinheiro(total - pagos)}</span>}
            </div>
            {troco > 0 && <p className="text-lg font-semibold tabular-nums">Troco: {formatarDinheiro(troco)}</p>}
          </div>
        )}

        {erro && <p className="text-sm text-perigo">{erro}</p>}
        <MensagemErro erro={vender.error} />
        <Botao className="py-3 text-base" disabled={!carrinho.length || vender.isPending} onClick={finalizar}>
          {vender.isPending ? 'Vendendo...' : `Finalizar venda · ${formatarDinheiro(total)}`}
        </Botao>
        {carrinho.length > 0 && (
          <button type="button" className="text-sm text-suave hover:underline" onClick={() => setCarrinho([])}>
            Limpar pedido
          </button>
        )}
      </aside>

      {concluido && (
        <Modal
          titulo="Venda concluída"
          aoFechar={() => {
            setConcluido(null);
            setCarrinho([]);
            setCpf('');
            setPagamentos([]);
          }}
        >
          <div className="flex flex-col gap-3 text-sm">
            <p>
              Pedido <strong className="text-lg tracking-wider">{concluido.codigo}</strong> · {concluido.quantidade} ingresso(s) ·{' '}
              {formatarDinheiro(concluido.total)}
            </p>
            {concluido.pagamentos.some((x) => x.valorRecebido && x.valorRecebido > x.valor) && (
              <p className="text-lg font-semibold">
                Troco:{' '}
                {formatarDinheiro(concluido.pagamentos.reduce((s, x) => s + (x.valorRecebido ? x.valorRecebido - x.valor : 0), 0))}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Botao
                type="button"
                variante="secundario"
                onClick={() => {
                  setConcluido(null);
                  setCarrinho([]);
                  setCpf('');
                  setPagamentos([]);
                }}
              >
                Nova venda
              </Botao>
              <Botao type="button" autoFocus onClick={() => window.open(`/imprimir/pedido/${concluido.id}`, '_blank', 'width=420,height=700')}>
                Imprimir ingressos
              </Botao>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
