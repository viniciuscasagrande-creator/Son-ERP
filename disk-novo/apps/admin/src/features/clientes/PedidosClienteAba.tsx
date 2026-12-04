import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatarDinheiro, StatusPedidoRotulo, type StatusPedido } from '@disk/shared';
import { api } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { dataHora, MensagemErro } from '../../components/ui';

interface PedidoResumo {
  id: number;
  codigo: string;
  status: StatusPedido;
  total: number;
  quantidade: number;
  criadoEm: string;
  evento: { id: number; nome: string; dataShow: string };
  pontoVenda: { nome: string };
}

/** Últimos 20 pedidos do cliente. */
export function PedidosClienteAba({ clienteId }: { clienteId: number }) {
  const podeImprimir = useTemPermissao()('vendas.ver');
  const q = useQuery({ queryKey: ['cliente-pedidos', clienteId], queryFn: () => api<PedidoResumo[]>(`/clientes/${clienteId}/pedidos`) });
  return (
    <div>
      <MensagemErro erro={q.error} />
      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Pedido', 'Data', 'Evento', 'Ponto de venda', 'Qtd.', 'Total', 'Status', ''].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {q.data?.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="px-3 py-2 font-mono">
                  {podeImprimir ? <Link to={`/vendas/${p.id}`} className="underline">{p.codigo}</Link> : p.codigo}
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{dataHora(p.criadoEm)}</td>
                <td className="px-3 py-2">
                  {p.evento.nome}
                  <span className="block text-xs text-suave">{dataHora(p.evento.dataShow)}</span>
                </td>
                <td className="px-3 py-2">{p.pontoVenda.nome}</td>
                <td className="px-3 py-2">{p.quantidade}</td>
                <td className="px-3 py-2 whitespace-nowrap">{formatarDinheiro(p.total)}</td>
                <td className="px-3 py-2">{StatusPedidoRotulo[p.status]}</td>
                <td className="px-3 py-2 text-right">
                  {podeImprimir && p.status === 'PAGO' && (
                    <a className="underline" href={`/imprimir/pedido/${p.id}`} target="_blank" rel="noreferrer">Reimprimir</a>
                  )}
                </td>
              </tr>
            ))}
            {q.data?.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-suave">Este cliente ainda não tem pedidos.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
