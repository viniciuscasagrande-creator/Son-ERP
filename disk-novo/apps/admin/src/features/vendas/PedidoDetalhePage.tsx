import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatarCpf, formatarDinheiro, formatarTelefone, StatusIngressoRotulo, StatusPagamentoRotulo, StatusPedidoRotulo } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { Botao, dataHora, MensagemErro, Modal, Selecao } from '../../components/ui';
import { LogEntidade } from '../../components/LogEntidade';
import { StatusPedidoSelo } from './StatusPedidoSelo';
import type { Pedido } from './tipos';

const rotulosLog: Record<string, string> = {
  codigo: 'Código', evento: 'Evento', itens: 'Itens', total: 'Total', pagamentos: 'Pagamentos', ingressos: 'Ingressos',
  status: 'Status', motivo: 'Motivo', estorno: 'Estorno', caixa: 'Caixa',
};
const acoesLog = { VENDER: 'Venda', IMPRIMIR: 'Impressão', REIMPRIMIR: 'Reimpressão', CANCELAR: 'Cancelamento' };

/** Detalhe do pedido: itens, ingressos, pagamentos, cancelamento, reimpressão e log. */
export function PedidoDetalhePage() {
  const { id } = useParams();
  const tem = useTemPermissao();
  const [cancelar, setCancelar] = useState(false);
  const q = useQuery({ queryKey: ['pedido', Number(id)], queryFn: () => api<Pedido>(`/pedidos/${id}`) });
  const p = q.data;
  if (q.error) return <MensagemErro erro={q.error} />;
  if (!p) return <p className="text-suave">Carregando...</p>;
  const ingressos = p.itens.flatMap((i) => i.ingressos.map((x) => ({ ...x, item: i })));
  const imprimir = () => window.open(`/imprimir/pedido/${p.id}`, '_blank', 'width=420,height=800');

  return (
    <div>
      <Link to="/vendas" className="text-sm text-suave hover:text-texto">‹ Pesquisa de vendas</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            Pedido <span className="font-mono">{p.codigo}</span>
          </h1>
          <p className="text-sm text-suave">
            <StatusPedidoSelo status={p.status} /> · {dataHora(p.criadoEm)} · {p.pontoVenda.nome}
            {p.vendedor ? ` · ${p.vendedor.nome}` : ' · Site'}
            {p.caixaId ? ` · Caixa ${p.caixaId}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          {p.status === 'PAGO' && <Botao variante="secundario" onClick={imprimir}>Reimprimir ingressos</Botao>}
          {p.status === 'PAGO' && tem('vendas.cancelar') && <Botao variante="perigo" onClick={() => setCancelar(true)}>Cancelar pedido</Botao>}
        </div>
      </div>

      {p.canceladoEm && (
        <div className="mt-4 rounded border bg-perigo-fundo px-4 py-3 text-sm">
          <strong className="text-perigo">{StatusPedidoRotulo[p.status]}</strong> em {dataHora(p.canceladoEm)} por {p.canceladoPor?.nome ?? '-'}.
          {p.motivoCancelamento && <span className="block">Motivo: {p.motivoCancelamento}</span>}
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Bloco titulo="Evento">
          <Link to={`/eventos/${p.evento.id}`} className="font-medium hover:underline">{p.evento.nome}</Link>
          <p className="text-suave">#{p.evento.id} · {dataHora(p.evento.dataShow)}</p>
          <p className="text-suave">{p.evento.local.nome} · {p.evento.local.cidade}/{p.evento.local.uf}</p>
        </Bloco>
        <Bloco titulo="Cliente">
          {p.cliente ? (
            <>
              <Link to={`/clientes/${p.cliente.id}`} className="font-medium hover:underline">{p.cliente.nome}</Link>
              {p.cliente.cpf && <p className="text-suave">CPF {formatarCpf(p.cliente.cpf)}</p>}
              {p.cliente.email && <p className="text-suave">{p.cliente.email}</p>}
              {p.cliente.celular && <p className="text-suave">{formatarTelefone(p.cliente.celular)}</p>}
            </>
          ) : (
            <p className="text-suave">Venda sem cliente identificado.</p>
          )}
        </Bloco>
        <Bloco titulo="Valores">
          <Linha rotulo="Ingressos" valor={formatarDinheiro(p.subtotal)} />
          <Linha rotulo="Taxas" valor={formatarDinheiro(p.taxas)} />
          {p.desconto > 0 && <Linha rotulo="Desconto" valor={`− ${formatarDinheiro(p.desconto)}`} />}
          <Linha rotulo="Total" valor={formatarDinheiro(p.total)} forte />
          {p.modoEntrega && <Linha rotulo="Entrega" valor={p.modoEntrega.nome} />}
        </Bloco>
      </div>

      <h2 className="mt-6 mb-2 font-semibold">Itens</h2>
      <Tabela cabecalho={['Área', 'Modalidade', 'Qtd.', 'Ingresso', 'Taxa', 'Unitário', 'Total']}>
        {p.itens.map((i) => (
          <tr key={i.id} className="border-t">
            <td className="px-3 py-2">{i.area.nome}</td>
            <td className="px-3 py-2">{i.modalidade.nome}</td>
            <td className="px-3 py-2">{i.quantidade}</td>
            <td className="px-3 py-2">{formatarDinheiro(i.taxaPorDentro ? i.valorUnitario - i.taxaUnitaria : i.valorUnitario)}</td>
            <td className="px-3 py-2">{formatarDinheiro(i.taxaUnitaria)}{i.taxaPorDentro ? ' (inclusa)' : ''}</td>
            <td className="px-3 py-2">{formatarDinheiro(i.totalUnitario)}</td>
            <td className="px-3 py-2">{formatarDinheiro(i.totalUnitario * i.quantidade)}</td>
          </tr>
        ))}
      </Tabela>

      <h2 className="mt-6 mb-2 font-semibold">Pagamentos</h2>
      <Tabela cabecalho={['Forma', 'Valor', 'Detalhe', 'Status']}>
        {p.pagamentos.map((g) => (
          <tr key={g.id} className="border-t">
            <td className="px-3 py-2">{g.formaPagamento.nome}</td>
            <td className="px-3 py-2">{formatarDinheiro(g.valor)}</td>
            <td className="px-3 py-2 text-suave">
              {[
                g.parcelas > 1 && `${g.parcelas}x`,
                g.valorRecebido != null && g.valorRecebido > g.valor && `recebido ${formatarDinheiro(g.valorRecebido)}, troco ${formatarDinheiro(g.valorRecebido - g.valor)}`,
                g.autorizacao && `autorização ${g.autorizacao}`,
                g.codigoTransacao && `transação ${g.codigoTransacao}`,
              ].filter(Boolean).join(' · ')}
            </td>
            <td className={`px-3 py-2 ${g.status === 'ESTORNADO' ? 'text-perigo' : ''}`}>{StatusPagamentoRotulo[g.status]}</td>
          </tr>
        ))}
        {p.pagamentos.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-suave">Sem pagamento.</td></tr>}
      </Tabela>

      <h2 className="mt-6 mb-2 font-semibold">Ingressos</h2>
      <Tabela cabecalho={['Código', 'Área · modalidade', 'Titular', 'Status', 'Impressões']}>
        {ingressos.map((x) => (
          <tr key={x.id} className="border-t">
            <td className="px-3 py-2 font-mono">{x.codigo}</td>
            <td className="px-3 py-2">{x.item.area.nome} · {x.item.modalidade.nome}</td>
            <td className="px-3 py-2">{x.nomeTitular ? `${x.nomeTitular}${x.cpfTitular ? ` · ${formatarCpf(x.cpfTitular)}` : ''}` : <span className="text-suave">-</span>}</td>
            <td className={`px-3 py-2 ${x.status === 'CANCELADO' ? 'text-perigo' : x.status === 'UTILIZADO' ? 'text-suave' : ''}`}>{StatusIngressoRotulo[x.status]}</td>
            <td className="px-3 py-2">{x.impressoes}{x.impressoEm ? <span className="text-suave"> · última {dataHora(x.impressoEm)}</span> : ''}</td>
          </tr>
        ))}
      </Tabela>

      <h2 className="mt-6 mb-2 font-semibold">Log</h2>
      <LogEntidade entidade="Pedido" id={p.id} rotuloCampo={(c) => rotulosLog[c] ?? c} acoes={acoesLog} valores={StatusPedidoRotulo} />

      {cancelar && <CancelarPedido pedido={p} aoFechar={() => setCancelar(false)} />}
    </div>
  );
}

function CancelarPedido({ pedido: p, aoFechar }: { pedido: Pedido; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [origem, setOrigem] = useState('');
  const [motivo, setMotivo] = useState('');
  const dinheiro = p.pagamentos.filter((g) => g.status === 'PAGO' && g.formaPagamento.tipo === 'DINHEIRO').reduce((s, g) => s + g.valor, 0);
  const m = useMutation({
    mutationFn: () => enviar<Pedido>(`/pedidos/${p.id}/cancelar`, 'POST', { origem, motivo }),
    onSuccess: (novo) => {
      qc.setQueryData(['pedido', p.id], novo);
      qc.invalidateQueries({ queryKey: ['pedidos'] });
      qc.invalidateQueries({ queryKey: ['auditoria', 'Pedido', p.id] });
      qc.invalidateQueries({ queryKey: ['caixa'] });
      aoFechar();
    },
  });
  return (
    <Modal titulo={`Cancelar pedido ${p.codigo}`} aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <p className="text-sm">
          Os {p.quantidade} ingresso(s) deixam de valer, voltam para o estoque e os pagamentos ({formatarDinheiro(p.total)}) são estornados.
        </p>
        {dinheiro > 0 && (
          <p className="rounded bg-aviso-fundo px-3 py-2 text-sm text-aviso">
            Devolva {formatarDinheiro(dinheiro)} em dinheiro ao cliente: o valor sai do seu caixa aberto.
          </p>
        )}
        <p className="text-xs text-suave">Cartão e PIX: o estorno é lançado no seu caixa aberto; sem caixa aberto, fica para o financeiro.</p>
        <Selecao label="Cancelado por *" value={origem} onChange={(e) => setOrigem(e.target.value)}>
          <option value="">Selecione...</option>
          <option value="CLIENTE">Pedido do cliente</option>
          <option value="EMPRESA">Decisão da empresa</option>
        </Selecao>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Motivo *</span>
          <textarea className="min-h-20 rounded border bg-superficie px-3 py-2" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} />
        </label>
        <MensagemErro erro={m.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Voltar</Botao>
          <Botao variante="perigo" disabled={!origem || motivo.trim().length < 5 || m.isPending}>Confirmar cancelamento</Botao>
        </div>
      </form>
    </Modal>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded border bg-superficie p-4 text-sm">
      <h3 className="mb-2 text-xs font-medium tracking-wide text-suave uppercase">{titulo}</h3>
      {children}
    </div>
  );
}

function Linha({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <p className={`flex justify-between ${forte ? 'mt-1 border-t pt-1 font-semibold' : ''}`}>
      <span className={forte ? '' : 'text-suave'}>{rotulo}</span>
      <span>{valor}</span>
    </p>
  );
}

function Tabela({ cabecalho, children }: { cabecalho: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded border bg-superficie">
      <table className="w-full text-left text-sm">
        <thead className="bg-realce text-suave">
          <tr>{cabecalho.map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
