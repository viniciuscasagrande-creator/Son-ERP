import { useQuery } from '@tanstack/react-query';
import { api, type Pagina } from '../lib/api';
import { dataHora, MensagemErro } from './ui';
import type { LinhaLog } from '../features/controle-acesso/tipos';

const acoesPadrao: Record<string, string> = { CRIAR: 'Cadastro', ALTERAR: 'Alteração' };

/** Valores legíveis: true/false → Sim/Não, data ISO → data e hora local; o resto passa por `valores`. */
function legivel(v: string | null, valores: Record<string, string>) {
  if (v === null) return '';
  if (v === 'true') return 'Sim';
  if (v === 'false') return 'Não';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return dataHora(v);
  return valores[v] ?? v;
}

/** Log de alterações de um registro (data, usuário, ação, campo, antes e depois). */
export function LogEntidade({
  entidade,
  id,
  rotuloCampo = (c) => c,
  acoes = {},
  valores = {},
  rota,
  vazio = 'Nenhum registro.',
}: {
  entidade: string;
  id: number;
  rotuloCampo?: (campo: string) => string;
  acoes?: Record<string, string>;
  /** Tradução de valores de enum (ex.: PARA_VENDA → "Para venda"). */
  valores?: Record<string, string>;
  /** Outra origem com o mesmo formato (ex.: log só dos produtores do evento). */
  rota?: string;
  vazio?: string;
}) {
  const caminho = rota ?? `/auditoria?entidade=${entidade}&entidadeId=${id}&pageSize=200`;
  const log = useQuery({
    queryKey: ['auditoria', entidade, id, ...(rota ? [rota] : [])],
    queryFn: () => api<Pagina<LinhaLog>>(caminho),
  });
  const nomeAcao = (a: string) => acoes[a] ?? acoesPadrao[a] ?? a;

  return (
    <div>
      <MensagemErro erro={log.error} />
      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Data', 'Usuário', 'Ação', 'Campo', 'Antes', 'Depois'].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {log.data?.itens.map((l) => (
              <tr key={l.id} className="border-t align-top">
                <td className="px-3 py-2 whitespace-nowrap">{dataHora(l.criadoEm)}</td>
                <td className="px-3 py-2">{l.usuarioNome ?? '-'}</td>
                <td className="px-3 py-2 whitespace-nowrap">{nomeAcao(l.acao)}</td>
                <td className="px-3 py-2">{l.campo ? rotuloCampo(l.campo) : ''}</td>
                <td className="max-w-xs truncate px-3 py-2 text-suave" title={l.valorAntes ?? ''}>{legivel(l.valorAntes, valores)}</td>
                <td className="max-w-xs truncate px-3 py-2" title={l.valorDepois ?? ''}>{legivel(l.valorDepois, valores)}</td>
              </tr>
            ))}
            {log.data?.itens.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-suave">{vazio}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
