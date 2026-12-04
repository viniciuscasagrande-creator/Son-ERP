import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type Pagina } from '../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Selecao } from '../../components/ui';
import type { LinhaLog } from './tipos';

const acoes: Record<string, string> = {
  CRIAR: 'Criou',
  ALTERAR: 'Alterou',
  INATIVAR: 'Inativou',
  LOGIN: 'Entrou no sistema',
  TROCAR_SENHA: 'Trocou a senha',
  REDEFINIR_SENHA: 'Redefiniu a senha',
};

export function LogAba() {
  const [entidade, setEntidade] = useState('');
  const [entidadeId, setEntidadeId] = useState('');
  const [page, setPage] = useState(1);

  const log = useQuery({
    queryKey: ['auditoria', entidade, entidadeId, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: '50' });
      if (entidade) qs.set('entidade', entidade);
      if (entidadeId) qs.set('entidadeId', entidadeId);
      return api<Pagina<LinhaLog>>(`/auditoria?${qs}`);
    },
  });

  const paginas = log.data ? Math.max(1, Math.ceil(log.data.total / log.data.pageSize)) : 1;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Selecao label="Tipo" value={entidade} onChange={(e) => { setEntidade(e.target.value); setPage(1); }}>
            <option value="">Todos</option>
            <option value="Usuario">Usuário</option>
            <option value="Perfil">Perfil</option>
            <option value="Cliente">Cliente</option>
          </Selecao>
        </div>
        <div className="w-32">
          <Campo label="Código" value={entidadeId} onChange={(e) => { setEntidadeId(e.target.value.trim()); setPage(1); }} />
        </div>
      </div>

      <MensagemErro erro={log.error} />

      <div className="mt-4 overflow-x-auto rounded border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              {['Data', 'Usuário', 'Ação', 'Registro', 'Campo', 'Antes', 'Depois'].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {log.data?.itens.map((l) => (
              <tr key={l.id} className="border-t align-top">
                <td className="px-3 py-2 whitespace-nowrap">{dataHora(l.criadoEm)}</td>
                <td className="px-3 py-2">{l.usuarioNome ?? '-'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{acoes[l.acao] ?? l.acao}</td>
                <td className="px-3 py-2 whitespace-nowrap">{l.entidade} #{l.entidadeId}</td>
                <td className="px-3 py-2">{l.campo}</td>
                <td className="max-w-xs truncate px-3 py-2 text-slate-500" title={l.valorAntes ?? ''}>{l.valorAntes}</td>
                <td className="max-w-xs truncate px-3 py-2" title={l.valorDepois ?? ''}>{l.valorDepois}</td>
              </tr>
            ))}
            {log.data?.itens.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-500">Nenhum registro.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center gap-3 text-sm">
        <Botao variante="secundario" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</Botao>
        <span>Página {page} de {paginas}</span>
        <Botao variante="secundario" disabled={page >= paginas} onClick={() => setPage(page + 1)}>Próxima</Botao>
      </div>
    </div>
  );
}
