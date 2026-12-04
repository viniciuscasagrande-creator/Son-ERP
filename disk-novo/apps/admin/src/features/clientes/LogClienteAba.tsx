import { useQuery } from '@tanstack/react-query';
import { api, type Pagina } from '../../lib/api';
import { dataHora, MensagemErro } from '../../components/ui';
import type { LinhaLog } from '../controle-acesso/tipos';

const rotulosCampo: Record<string, string> = {
  nome: 'Nome',
  cpf: 'CPF',
  rg: 'RG',
  nascimento: 'Nascimento',
  email: 'E-mail',
  telResidencial: 'Telefone residencial',
  celular: 'Celular',
  status: 'Status',
  origem: 'Origem',
  aceitaEmail: 'Aceita e-mail',
  aceitaWhatsapp: 'Aceita WhatsApp',
  aceitaSms: 'Aceita SMS',
  consentimentoEm: 'Data da autorização',
};

/** "endereco#12.rua" vira "Endereço 12 · rua". */
function rotulo(campo: string | null) {
  if (!campo) return '';
  const m = campo.match(/^endereco#(\d+)\.(.+)$/);
  if (m) return `Endereço ${m[1]} · ${m[2]}`;
  return rotulosCampo[campo] ?? campo;
}

const acoes: Record<string, string> = {
  CRIAR: 'Cadastro',
  ALTERAR: 'Alteração',
  STATUS_BLOQUEADO: 'Bloqueio',
  STATUS_INATIVO: 'Inativação',
  STATUS_NORMAL: 'Reativação',
};

export function LogClienteAba({ clienteId }: { clienteId: number }) {
  const log = useQuery({
    queryKey: ['auditoria', 'Cliente', clienteId],
    queryFn: () => api<Pagina<LinhaLog>>(`/auditoria?entidade=Cliente&entidadeId=${clienteId}&pageSize=200`),
  });

  return (
    <div>
      <MensagemErro erro={log.error} />
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 text-slate-600">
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
                <td className="px-3 py-2 whitespace-nowrap">{acoes[l.acao] ?? l.acao}</td>
                <td className="px-3 py-2">{rotulo(l.campo)}</td>
                <td className="max-w-xs truncate px-3 py-2 text-slate-500" title={l.valorAntes ?? ''}>{l.valorAntes}</td>
                <td className="max-w-xs truncate px-3 py-2" title={l.valorDepois ?? ''}>{l.valorDepois}</td>
              </tr>
            ))}
            {log.data?.itens.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">Nenhum registro.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
