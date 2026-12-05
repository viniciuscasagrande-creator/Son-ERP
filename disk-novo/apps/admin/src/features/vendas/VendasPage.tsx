import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatarCpf, formatarDinheiro, StatusPagamentoRotulo, StatusPedido, StatusPedidoRotulo, TipoPedidoRotulo, type StatusPagamento } from '@disk/shared';
import { api } from '../../lib/api';
import { dataCurta } from '../../lib/datas';
import { Botao, Campo, dataHora, MensagemErro, Selecao } from '../../components/ui';
import { useCadastro } from '../eventos/useCadastro';
import { StatusPedidoSelo } from './StatusPedidoSelo';
import type { PesquisaPedidos } from './tipos';

const PAGINA = 50;

// Equivalente à "Pesquisa de Vendas" do Sige. Os filtros ficam na URL; a seleção serve para imprimir em lote.
export function VendasPage() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(params));
  const [selecao, setSelecao] = useState<Set<number>>(new Set());
  const pontos = useCadastro('/pontos-venda', { todos: true });
  const formas = useCadastro('/formas-pagamento', { todos: true });
  const modos = useCadastro('/modos-entrega', { todos: true });
  const vendedores = useQuery({ queryKey: ['vendedores'], staleTime: 60_000, queryFn: () => api<{ id: number; nome: string }[]>('/pedidos/vendedores') });

  const page = Number(params.get('page') ?? 1);
  const consulta = useQuery({
    queryKey: ['pedidos', params.toString()],
    placeholderData: keepPreviousData,
    queryFn: () => api<PesquisaPedidos>(`/pedidos?${params}&pageSize=${PAGINA}`),
  });
  const paginas = consulta.data ? Math.max(1, Math.ceil(consulta.data.total / PAGINA)) : 1;
  const campo = (nome: string) => ({
    value: form[nome] ?? '',
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [nome]: e.target.value }),
  });
  const irPara = (p: number) => {
    const n = new URLSearchParams(params);
    n.set('page', String(p));
    setParams(n);
  };
  const itens = consulta.data?.itens ?? [];
  const pagosDaPagina = itens.filter((p) => p.status === 'PAGO');
  const todosMarcados = pagosDaPagina.length > 0 && pagosDaPagina.every((p) => selecao.has(p.id));
  const alternar = (id: number) => {
    const n = new Set(selecao);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSelecao(n);
  };
  const imprimir = () => window.open(`/imprimir/pedidos?ids=${[...selecao].join(',')}`, '_blank', 'width=420,height=800');

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Pesquisa de vendas</h1>
        <div className="flex items-center gap-3">
          {selecao.size > 0 && <span className="text-sm text-suave">{selecao.size} selecionado(s)</span>}
          <Botao disabled={!selecao.size || selecao.size > 50} onClick={imprimir} title={selecao.size > 50 ? 'No máximo 50 por vez' : undefined}>
            Imprimir selecionados
          </Botao>
        </div>
      </div>

      <form
        className="mt-4 grid grid-cols-1 gap-3 rounded border bg-superficie p-4 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          setSelecao(new Set());
          setParams(Object.fromEntries(Object.entries(form).filter(([k, v]) => v.trim() && k !== 'page')));
        }}
      >
        <Campo label="Código (pedido ou ingresso)" {...campo('codigo')} />
        <Campo label="Cliente (nome ou CPF)" {...campo('cliente')} />
        <Campo label="E-mail" {...campo('email')} />
        <Campo label="Código do evento" inputMode="numeric" {...campo('eventoId')} />
        <Selecao label="Status do pedido" {...campo('status')}>
          <option value="">Todos</option>
          {Object.values(StatusPedido).map((s) => <option key={s} value={s}>{StatusPedidoRotulo[s]}</option>)}
          <option value="CANCELADOS">Todos os cancelados</option>
        </Selecao>
        <Selecao label="Pagamento" {...campo('formaPagamentoId')}>
          <option value="">Todos</option>
          {formas.data?.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </Selecao>
        <Selecao label="Status do pagamento" {...campo('statusPagamento')}>
          <option value="">Todos</option>
          {(Object.keys(StatusPagamentoRotulo) as StatusPagamento[]).map((s) => <option key={s} value={s}>{StatusPagamentoRotulo[s]}</option>)}
        </Selecao>
        <Campo label="Transação / autorização" {...campo('transacao')} />
        <Selecao label="Ponto de venda" {...campo('pontoVendaId')}>
          <option value="">Todos</option>
          {pontos.data?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </Selecao>
        <Selecao label="Vendedor" {...campo('vendedorId')}>
          <option value="">Todos</option>
          {vendedores.data?.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}
        </Selecao>
        <Selecao label="Entrega" {...campo('modoEntregaId')}>
          <option value="">Todas</option>
          {modos.data?.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
        </Selecao>
        <Selecao label="Tipo" {...campo('tipo')}>
          <option value="">Vendas</option>
          <option value="CORTESIA">Cortesias</option>
          <option value="PROMOTOR">Tickets de promotor</option>
          <option value="TODOS">Todos</option>
        </Selecao>
        <div className="grid grid-cols-2 gap-2">
          <Campo label="De" type="date" {...campo('de')} />
          <Campo label="Até" type="date" {...campo('ate')} />
        </div>
        <div className="flex items-end gap-2 md:col-span-4">
          <Botao>Procurar</Botao>
          <Botao type="button" variante="secundario" onClick={() => { setForm({}); setSelecao(new Set()); setParams({}); }}>Limpar</Botao>
        </div>
      </form>

      <div className="mt-4"><MensagemErro erro={consulta.error} /></div>

      {consulta.data && (
        <div className="mt-2 overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                <th className="w-8 px-3 py-2">
                  <input
                    type="checkbox"
                    aria-label="Selecionar os pagos desta página"
                    checked={todosMarcados}
                    onChange={() => {
                      const n = new Set(selecao);
                      for (const p of pagosDaPagina) {
                        if (todosMarcados) n.delete(p.id);
                        else n.add(p.id);
                      }
                      setSelecao(n);
                    }}
                  />
                </th>
                {['Pedido', 'Data', 'Cliente', 'Evento', 'Ponto / vendedor', 'Pagamento', 'Qtd.', 'Total', 'Status'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {itens.map((p) => (
                <tr key={p.id} onClick={() => navegar(p.tipo === 'VENDA' ? `/vendas/${p.id}` : `/ticket/lotes/${p.id}`)} className="cursor-pointer border-t align-top hover:bg-realce">
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    {p.status === 'PAGO' && <input type="checkbox" aria-label={`Selecionar ${p.codigo}`} checked={selecao.has(p.id)} onChange={() => alternar(p.id)} />}
                  </td>
                  <td className="px-3 py-2 font-mono">{p.codigo}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{dataHora(p.criadoEm)}</td>
                  <td className="px-3 py-2">
                    {p.tipo !== 'VENDA' ? (
                      <>
                        {p.destinatario}
                        <span className="block text-xs text-suave">{TipoPedidoRotulo[p.tipo]}</span>
                      </>
                    ) : p.cliente ? (
                      <>
                        {p.cliente.nome}
                        {p.cliente.cpf && <span className="block text-xs text-suave">{formatarCpf(p.cliente.cpf)}</span>}
                      </>
                    ) : (
                      <span className="text-suave">Sem cliente</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {p.evento.nome}
                    <span className="block text-xs text-suave">#{p.evento.id} · {dataCurta(p.evento.dataShow)}</span>
                  </td>
                  <td className="px-3 py-2">
                    {p.pontoVenda.nome}
                    <span className="block text-xs text-suave">{p.vendedor?.nome ?? 'Site'}</span>
                  </td>
                  <td className="px-3 py-2">
                    {p.pagamentos.map((g, i) => (
                      <span key={i} className={`block whitespace-nowrap ${g.status === 'ESTORNADO' ? 'text-suave line-through' : ''}`}>
                        {g.formaPagamento.nome} {formatarDinheiro(g.valor)}
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2">{p.quantidade}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatarDinheiro(p.total)}</td>
                  <td className="px-3 py-2"><StatusPedidoSelo status={p.status} tipo={p.tipo} /></td>
                </tr>
              ))}
              {itens.length === 0 && (
                <tr><td colSpan={10} className="px-3 py-6 text-center text-suave">Nenhuma venda encontrada.</td></tr>
              )}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center gap-3 border-t px-3 py-2 text-xs text-suave">
            <span>{consulta.data.total} pedido(s)</span>
            <span>
              Pagos: {consulta.data.pagos.pedidos} pedido(s) · {consulta.data.pagos.ingressos} ingresso(s) ·{' '}
              <strong className="text-texto">{formatarDinheiro(consulta.data.pagos.valor)}</strong>
            </span>
            {paginas > 1 && (
              <>
                <button disabled={page <= 1} onClick={() => irPara(page - 1)} className="ml-auto disabled:opacity-40">‹ Anterior</button>
                <span>Página {page} de {paginas}</span>
                <button disabled={page >= paginas} onClick={() => irPara(page + 1)} className="disabled:opacity-40">Próxima ›</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
