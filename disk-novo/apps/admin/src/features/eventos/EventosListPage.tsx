import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { StatusEvento, StatusEventoRotulo } from '@disk/shared';
import { api, enviar, type Pagina } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { dataCurta, deInputDataHora } from '../../lib/datas';
import { Botao, Campo, MensagemErro, Modal, Selecao } from '../../components/ui';
import { useCadastro } from './useCadastro';
import { StatusEventoSelo } from './StatusEventoSelo';
import type { Evento, EventoResumo } from './tipos';

const PAGINA = 50;

// Equivalente à tela "Procurar Evento" do Sige. Os filtros ficam na URL.
export function EventosListPage() {
  const tem = useTemPermissao();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(params));
  const [novo, setNovo] = useState(false);
  const locais = useCadastro('/locais');

  const page = Number(params.get('page') ?? 1);
  const consulta = useQuery({
    queryKey: ['eventos', params.toString()],
    placeholderData: keepPreviousData,
    queryFn: () => api<Pagina<EventoResumo>>(`/eventos?${params}&pageSize=${PAGINA}`),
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

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Procurar eventos</h1>
        {tem('eventos.editar') && <Botao onClick={() => setNovo(true)}>Novo evento</Botao>}
      </div>

      <form
        className="mt-4 grid grid-cols-1 gap-3 rounded border bg-superficie p-4 md:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(Object.fromEntries(Object.entries(form).filter(([k, v]) => v.trim() && k !== 'page')));
        }}
      >
        <Campo label="Nome" {...campo('nome')} />
        <Campo label="Código" {...campo('codigo')} />
        <Selecao label="Local" {...campo('localId')}>
          <option value="">Todos</option>
          {locais.data?.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
        </Selecao>
        <Campo label="Cidade" {...campo('cidade')} />
        <Selecao label="Status" {...campo('status')}>
          <option value="">Todos</option>
          {Object.values(StatusEvento).map((s) => <option key={s} value={s}>{StatusEventoRotulo[s]}</option>)}
        </Selecao>
        <Campo label="Show de" type="date" {...campo('de')} />
        <Campo label="Show até" type="date" {...campo('ate')} />
        <div className="flex items-end gap-2">
          <Botao>Procurar</Botao>
          <Botao type="button" variante="secundario" onClick={() => { setForm({}); setParams({}); }}>Limpar</Botao>
        </div>
      </form>

      <div className="mt-4"><MensagemErro erro={consulta.error} /></div>

      {consulta.data && (
        <div className="mt-2 overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                {['Código', 'Nome', 'Data', 'Local', 'Status'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {consulta.data.itens.map((e) => (
                <tr key={e.id} onClick={() => navegar(`/eventos/${e.id}`)} className="cursor-pointer border-t hover:bg-realce">
                  <td className="px-3 py-2 text-suave">{e.codigoLegado ?? e.id}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{e.nome}</div>
                    {e.grupo && <div className="text-xs text-suave">{e.grupo.nome}</div>}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {dataCurta(e.dataShow)}{' '}
                    <span className="text-suave">{new Date(e.dataShow).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                  </td>
                  <td className="px-3 py-2">{e.local.nome} <span className="text-suave">· {e.local.cidade}/{e.local.uf}</span></td>
                  <td className="px-3 py-2"><StatusEventoSelo status={e.status} /></td>
                </tr>
              ))}
              {consulta.data.itens.length === 0 && (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-suave">Nenhum evento encontrado.</td></tr>
              )}
            </tbody>
          </table>
          <div className="flex items-center gap-3 border-t px-3 py-2 text-xs text-suave">
            <span>{consulta.data.total} evento(s)</span>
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

      {novo && <NovoEvento aoFechar={() => setNovo(false)} aoCriar={(id) => navegar(`/eventos/${id}`)} />}
    </div>
  );
}

function NovoEvento({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: (id: number) => void }) {
  const locais = useCadastro('/locais');
  const grupos = useCadastro('/grupos-eventos');
  const [f, setF] = useState({ nome: '', localId: '', dataShow: '', grupoId: '' });
  const criar = useMutation({
    mutationFn: () =>
      enviar<Evento>('/eventos', 'POST', { ...f, dataShow: deInputDataHora(f.dataShow), localId: Number(f.localId), grupoId: f.grupoId || null }),
    onSuccess: (e) => aoCriar(e.id),
  });

  return (
    <Modal titulo="Novo evento" aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); criar.mutate(); }}>
        <Campo label="Nome do evento *" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoFocus />
        <Selecao label="Local *" value={f.localId} onChange={(e) => setF({ ...f, localId: e.target.value })}>
          <option value="">Selecione...</option>
          {locais.data?.map((l) => <option key={l.id} value={l.id}>{l.nome} ({String(l.cidade)}/{String(l.uf)})</option>)}
        </Selecao>
        {locais.data?.length === 0 && (
          <p className="text-xs text-aviso">Nenhum local cadastrado. Cadastre em Configuração &gt; Locais.</p>
        )}
        <Campo label="Data e hora do show *" type="datetime-local" value={f.dataShow} onChange={(e) => setF({ ...f, dataShow: e.target.value })} />
        <Selecao label="Grupo (sessões do mesmo espetáculo)" value={f.grupoId} onChange={(e) => setF({ ...f, grupoId: e.target.value })}>
          <option value="">Nenhum</option>
          {grupos.data?.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
        </Selecao>
        <p className="text-xs text-suave">
          O evento começa como rascunho, com as modalidades, pontos de venda, formas de pagamento e modos de entrega
          ativos já marcados. Ajuste nas abas do cadastro.
        </p>
        <MensagemErro erro={criar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={f.nome.trim().length < 3 || !f.localId || !f.dataShow || criar.isPending}>Criar evento</Botao>
        </div>
      </form>
    </Modal>
  );
}
