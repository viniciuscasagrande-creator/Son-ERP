import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CategoriasDespesa, dinheiroParaCampo, formatarDinheiro, lerDinheiro } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { Botao, Campo, MensagemErro, Modal } from '../../components/ui';
import { dataSimples, type Despesa } from './tipos';

/** Despesas do evento (descontadas do repasse). Só mudam com o borderô aberto. */
export function DespesasAba({ eventoId, podeEditar, aoMudar }: { eventoId: number; podeEditar: boolean; aoMudar: () => void }) {
  const consulta = useQuery({ queryKey: ['despesas', eventoId], queryFn: () => api<Despesa[]>(`/financeiro/eventos/${eventoId}/despesas`) });
  const [editando, setEditando] = useState<Despesa | 'nova' | null>(null);
  const [excluindo, setExcluindo] = useState<Despesa | null>(null);
  const excluir = useMutation({
    mutationFn: (id: number) => enviar(`/financeiro/despesas/${id}`, 'DELETE'),
    onSuccess: () => {
      setExcluindo(null);
      aoMudar();
    },
  });
  const lista = consulta.data ?? [];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm text-suave">{podeEditar ? 'Lance aqui o que sai do repasse do produtor.' : 'Despesas travadas (borderô fechado) ou sem permissão para lançar.'}</p>
        {podeEditar && <Botao onClick={() => setEditando('nova')}>Nova despesa</Botao>}
      </div>
      <MensagemErro erro={consulta.error} />
      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Data', 'Descrição', 'Categoria', 'Lançada por', 'Valor', ''].map((h, i) => (
                <th key={i} className={`px-3 py-2 font-medium ${i === 4 ? 'text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lista.map((d) => (
              <tr key={d.id} className="border-t align-top">
                <td className="px-3 py-2 whitespace-nowrap">{dataSimples(d.data)}</td>
                <td className="px-3 py-2">
                  {d.descricao}
                  {d.observacao && <span className="block text-xs text-suave">{d.observacao}</span>}
                </td>
                <td className="px-3 py-2">{d.categoria}</td>
                <td className="px-3 py-2 text-suave">{d.criadoPor.nome}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">{formatarDinheiro(d.valor)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {podeEditar && (
                    <>
                      <button className="text-suave hover:text-texto" onClick={() => setEditando(d)}>Editar</button>
                      <button className="ml-3 text-perigo hover:opacity-80" onClick={() => setExcluindo(d)}>Excluir</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {lista.length === 0 && consulta.data && <tr><td colSpan={6} className="px-3 py-6 text-center text-suave">Nenhuma despesa lançada.</td></tr>}
          </tbody>
          {lista.length > 0 && (
            <tfoot>
              <tr className="border-t font-medium">
                <td className="px-3 py-2" colSpan={4}>Total</td>
                <td className="px-3 py-2 text-right">{formatarDinheiro(lista.reduce((s, d) => s + d.valor, 0))}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {editando && (
        <DespesaModal
          eventoId={eventoId}
          despesa={editando === 'nova' ? null : editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            aoMudar();
          }}
        />
      )}
      {excluindo && (
        <Modal titulo="Excluir despesa" aoFechar={() => setExcluindo(null)}>
          <p className="text-sm">
            Excluir "{excluindo.descricao}" ({formatarDinheiro(excluindo.valor)})? Fica registrado no log.
          </p>
          <div className="mt-3"><MensagemErro erro={excluir.error} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <Botao variante="secundario" onClick={() => setExcluindo(null)}>Cancelar</Botao>
            <Botao variante="perigo" disabled={excluir.isPending} onClick={() => excluir.mutate(excluindo.id)}>Excluir</Botao>
          </div>
        </Modal>
      )}
    </div>
  );
}

function DespesaModal({ eventoId, despesa, aoFechar, aoSalvar }: { eventoId: number; despesa: Despesa | null; aoFechar: () => void; aoSalvar: () => void }) {
  const [form, setForm] = useState({
    descricao: despesa?.descricao ?? '',
    categoria: despesa?.categoria ?? '',
    valor: despesa ? dinheiroParaCampo(despesa.valor) : '',
    data: despesa?.data.slice(0, 10) ?? new Date().toLocaleDateString('sv-SE'),
    observacao: despesa?.observacao ?? '',
  });
  const salvar = useMutation({
    mutationFn: () => {
      const valor = lerDinheiro(form.valor);
      if (!valor) throw new Error('Informe o valor');
      const corpo = { ...form, valor };
      return despesa ? enviar(`/financeiro/despesas/${despesa.id}`, 'PUT', corpo) : enviar(`/financeiro/eventos/${eventoId}/despesas`, 'POST', corpo);
    },
    onSuccess: aoSalvar,
  });
  const campo = (nome: keyof typeof form) => ({ value: form[nome], onChange: (e: { target: { value: string } }) => setForm({ ...form, [nome]: e.target.value }) });
  return (
    <Modal titulo={despesa ? 'Editar despesa' : 'Nova despesa'} aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}>
        <Campo label="Descrição" autoFocus {...campo('descricao')} />
        <Campo label="Categoria" list="categorias-despesa" {...campo('categoria')} />
        <datalist id="categorias-despesa">
          {CategoriasDespesa.map((c) => <option key={c} value={c} />)}
        </datalist>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Valor (R$)" inputMode="decimal" {...campo('valor')} />
          <Campo label="Data" type="date" {...campo('data')} />
        </div>
        <Campo label="Observação" {...campo('observacao')} />
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={salvar.isPending}>Salvar</Botao>
        </div>
      </form>
    </Modal>
  );
}
