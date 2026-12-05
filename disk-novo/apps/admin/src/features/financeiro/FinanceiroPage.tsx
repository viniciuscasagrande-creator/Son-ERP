import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatarDinheiro } from '@disk/shared';
import { api, type Pagina } from '../../lib/api';
import { dataCurta } from '../../lib/datas';
import { Botao, Campo, dataHora, MensagemErro, Selecao } from '../../components/ui';
import type { EventoFinanceiro } from './tipos';

const PAGINA = 20;

/** Menu Financeiro: eventos com o líquido, o repasse ao produtor, quanto já foi pago e o que falta. */
export function FinanceiroPage() {
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [busca, setBusca] = useState(params.get('busca') ?? '');
  const [situacao, setSituacao] = useState(params.get('situacao') ?? '');
  const page = Number(params.get('page') ?? 1);
  const consulta = useQuery({
    queryKey: ['financeiro-eventos', params.toString()],
    placeholderData: keepPreviousData,
    queryFn: () => api<Pagina<EventoFinanceiro>>(`/financeiro/eventos?${params}&pageSize=${PAGINA}`),
  });
  const paginas = consulta.data ? Math.max(1, Math.ceil(consulta.data.total / PAGINA)) : 1;
  const irPara = (p: number) => {
    const n = new URLSearchParams(params);
    n.set('page', String(p));
    setParams(n);
  };

  return (
    <div>
      <h1 className="text-2xl font-semibold">Financeiro</h1>
      <p className="mt-1 text-sm text-suave">Borderô, despesas e repasse ao produtor de cada evento.</p>

      <form
        className="mt-4 flex flex-wrap items-end gap-3 rounded border bg-superficie p-4"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(Object.fromEntries(Object.entries({ busca: busca.trim(), situacao }).filter(([, v]) => v)));
        }}
      >
        <div className="min-w-64 flex-1"><Campo label="Evento" placeholder="Nome do evento" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
        <Selecao label="Borderô" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
          <option value="">Todos</option>
          <option value="ABERTO">Aberto</option>
          <option value="FECHADO">Fechado</option>
        </Selecao>
        <Botao>Procurar</Botao>
      </form>

      <div className="mt-4"><MensagemErro erro={consulta.error} /></div>

      {consulta.data && (
        <div className="mt-2 overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                {['Evento', 'Data', 'Ingressos', 'Líquido', 'Repasse', 'Repassado', 'Saldo', 'Borderô'].map((h, i) => (
                  <th key={h} className={`px-3 py-2 font-medium ${i >= 2 && i <= 6 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.map((e) => (
                <tr key={e.id} onClick={() => navegar(`/financeiro/eventos/${e.id}`)} className="cursor-pointer border-t hover:bg-realce">
                  <td className="px-3 py-2">
                    {e.nome}
                    <span className="block text-xs text-suave">#{e.id} · {e.local.nome} · {e.local.cidade}/{e.local.uf}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{dataCurta(e.dataShow)}</td>
                  <td className="px-3 py-2 text-right">{e.quantidade}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{formatarDinheiro(e.liquidoIngressos)}</td>
                  <td className={`px-3 py-2 text-right whitespace-nowrap font-medium ${e.repasse < 0 ? 'text-perigo' : ''}`}>{formatarDinheiro(e.repasse)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">{formatarDinheiro(e.repassado)}</td>
                  <td className={`px-3 py-2 text-right whitespace-nowrap ${e.saldo > 0 ? 'text-aviso font-medium' : e.saldo < 0 ? 'text-perigo' : 'text-suave'}`}>
                    {formatarDinheiro(e.saldo)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {e.fechadoEm ? (
                      <span className="text-sucesso font-medium">Fechado<span className="block text-xs font-normal text-suave">{dataHora(e.fechadoEm)}</span></span>
                    ) : (
                      <span className="text-suave">Aberto</span>
                    )}
                  </td>
                </tr>
              ))}
              {consulta.data.itens.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-suave">Nenhum evento encontrado.</td></tr>
              )}
            </tbody>
          </table>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-xs text-suave">
            <span>{consulta.data.total} evento(s)</span>
            {paginas > 1 && (
              <span className="ml-auto flex items-center gap-2">
                <button disabled={page <= 1} onClick={() => irPara(page - 1)} className="rounded border px-2 py-1 disabled:opacity-40">Anterior</button>
                {page} de {paginas}
                <button disabled={page >= paginas} onClick={() => irPara(page + 1)} className="rounded border px-2 py-1 disabled:opacity-40">Próxima</button>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
