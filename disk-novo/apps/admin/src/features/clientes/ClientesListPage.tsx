import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { formatarCpf, formatarTelefone, StatusCliente, StatusClienteRotulo } from '@disk/shared';
import { api, type Pagina } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { Botao, MensagemErro } from '../../components/ui';
import type { Cliente } from './tipos';

const camposFiltro = [
  { nome: 'documento', label: 'Documento (CPF)' },
  { nome: 'codigo', label: 'Código' },
  { nome: 'nome', label: 'Nome' },
  { nome: 'email', label: 'E-mail' },
  { nome: 'telefone', label: 'Telefone' },
  { nome: 'rg', label: 'RG' },
] as const;

const PAGINA = 50;

// Equivalente à tela "Procurar Clientes" do Sige. Os filtros ficam na URL, então
// voltar do cadastro para a pesquisa mantém o resultado.
export function ClientesListPage() {
  const tem = useTemPermissao();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(params));

  const pesquisou = [...params.keys()].some((k) => k !== 'page');
  const page = Number(params.get('page') ?? 1);

  const consulta = useQuery({
    queryKey: ['clientes', params.toString()],
    enabled: pesquisou,
    placeholderData: keepPreviousData,
    queryFn: () => api<Pagina<Cliente>>(`/clientes?${params}&pageSize=${PAGINA}`),
  });

  const procurar = () => {
    const limpos = Object.entries(form).filter(([k, v]) => v.trim() && k !== 'page');
    setParams(limpos.length ? Object.fromEntries(limpos) : { nome: '' });
  };
  const irPara = (p: number) => {
    const novo = new URLSearchParams(params);
    novo.set('page', String(p));
    setParams(novo);
  };
  const paginas = consulta.data ? Math.max(1, Math.ceil(consulta.data.total / PAGINA)) : 1;

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Procurar clientes</h1>
        {tem('clientes.editar') && (
          <Link to="/clientes/novo">
            <Botao>Novo cliente</Botao>
          </Link>
        )}
      </div>

      <form
        className="mt-4 grid grid-cols-1 gap-3 rounded border bg-white p-4 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          procurar();
        }}
      >
        {camposFiltro.map((c) => (
          <label key={c.nome} className="flex flex-col gap-1 text-sm">
            {c.label}
            <input
              className="rounded border px-2 py-1.5"
              value={form[c.nome] ?? ''}
              onChange={(e) => setForm({ ...form, [c.nome]: e.target.value })}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1 text-sm">
          Status
          <select
            className="rounded border bg-white px-2 py-1.5"
            value={form.status ?? ''}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            <option value="">Todos</option>
            {Object.values(StatusCliente).map((s) => (
              <option key={s} value={s}>{StatusClienteRotulo[s]}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <Botao>Procurar</Botao>
          <Botao
            type="button"
            variante="secundario"
            onClick={() => {
              setForm({});
              setParams({});
            }}
          >
            Limpar
          </Botao>
        </div>
      </form>

      <div className="mt-4">
        <MensagemErro erro={consulta.error} />
      </div>

      {!pesquisou && (
        <p className="mt-6 text-sm text-slate-500">
          Preencha um ou mais filtros e clique em Procurar (em branco lista todos).
        </p>
      )}

      {consulta.data && pesquisou && (
        <div className="mt-2 overflow-x-auto rounded border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                {['Código', 'Nome', 'E-mail', 'RG', 'CPF', 'Telefone', 'Celular', 'Status'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.map((c) => (
                <tr
                  key={c.id}
                  onClick={() => navegar(`/clientes/${c.id}`)}
                  className="cursor-pointer border-t hover:bg-slate-50"
                >
                  <td className="px-3 py-2">{c.codigoLegado ?? c.id}</td>
                  <td className="px-3 py-2 font-medium">{c.nome}</td>
                  <td className="px-3 py-2">{c.email}</td>
                  <td className="px-3 py-2">{c.rg}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{c.cpf && formatarCpf(c.cpf)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{c.telResidencial && formatarTelefone(c.telResidencial)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{c.celular && formatarTelefone(c.celular)}</td>
                  <td className="px-3 py-2">
                    <span className={c.status === 'NORMAL' ? '' : 'rounded bg-red-50 px-1.5 py-0.5 text-red-700'}>
                      {StatusClienteRotulo[c.status]}
                    </span>
                  </td>
                </tr>
              ))}
              {consulta.data.itens.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">Nenhum cliente encontrado.</td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-xs text-slate-500">
            <span>{consulta.data.total} cliente(s)</span>
            {paginas > 1 && (
              <>
                <button disabled={page <= 1} onClick={() => irPara(page - 1)} className="ml-auto disabled:opacity-40">
                  ‹ Anterior
                </button>
                <span>Página {page} de {paginas}</span>
                <button disabled={page >= paginas} onClick={() => irPara(page + 1)} className="disabled:opacity-40">
                  Próxima ›
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
