import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { StatusDocumentoRotulo, type StatusDocumento } from '@disk/shared';
import { baixar, enviar, enviarArquivo } from '../../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Modal, Selecao } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import type { Evento, EventoDocumento } from '../tipos';
import { Secao } from './comum';

const tamanho = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

const corStatus: Record<StatusDocumento, string> = {
  PENDENTE: 'bg-aviso-fundo text-aviso',
  APROVADO: 'bg-sucesso-fundo text-sucesso',
  RECUSADO: 'bg-perigo-fundo text-perigo',
};

export function DocumentacaoAba({ evento: e, podeEditar }: AbaEventoProps) {
  const qc = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [nome, setNome] = useState('');
  const [comentario, setComentario] = useState('');
  const [editando, setEditando] = useState<EventoDocumento | null>(null);

  const atualizar = (novo: Evento) => {
    qc.setQueryData(['evento', e.id], novo);
    qc.invalidateQueries({ queryKey: ['auditoria', 'Evento', e.id] });
  };
  const subir = useMutation({
    mutationFn: () => enviarArquivo<Evento>(`/eventos/${e.id}/documentos`, arquivo!, { nome, comentario }),
    onSuccess: (novo) => {
      atualizar(novo);
      setArquivo(null);
      setNome('');
      setComentario('');
    },
  });
  const download = useMutation({ mutationFn: (d: EventoDocumento) => baixar(`/eventos/${e.id}/documentos/${d.id}/arquivo`, d.nomeArquivo) });

  return (
    <div className="flex flex-col gap-4">
      {podeEditar && (
        <Secao titulo="Anexar documento" dica="Contratos, alvarás, ECAD, laudos... PDF, imagem, Word, Excel ou ZIP, até 20 MB. Uso interno: o produtor não vê esta aba.">
          <form
            className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end"
            onSubmit={(ev) => {
              ev.preventDefault();
              if (arquivo) subir.mutate();
            }}
          >
            <Campo label="Nome (opcional: usa o nome do arquivo)" value={nome} onChange={(ev) => setNome(ev.target.value)} maxLength={200} />
            <Campo label="Comentário" value={comentario} onChange={(ev) => setComentario(ev.target.value)} maxLength={2000} />
            <div className="flex items-end gap-2">
              <input
                ref={entrada}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.xls,.xlsx,.zip"
                className="hidden"
                onChange={(ev) => setArquivo(ev.target.files?.[0] ?? null)}
              />
              <Botao type="button" variante="secundario" onClick={() => entrada.current?.click()}>
                Escolher arquivo
              </Botao>
              <Botao disabled={!arquivo || subir.isPending}>{subir.isPending ? 'Enviando...' : 'Anexar'}</Botao>
            </div>
            {arquivo && (
              <p className="text-sm text-suave md:col-span-3">
                {arquivo.name} · {tamanho(arquivo.size)}
              </p>
            )}
          </form>
          <MensagemErro erro={subir.error} />
        </Secao>
      )}

      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Nome', 'Comentário', 'Status', 'Arquivo', 'Enviado', ''].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {e.documentos.map((d) => (
              <tr key={d.id} className="border-t align-top">
                <td className="px-3 py-2 font-medium">{d.nome}</td>
                <td className="max-w-xs px-3 py-2 whitespace-pre-line text-suave">{d.comentario}</td>
                <td className="px-3 py-2">
                  <span className={`rounded px-1.5 py-0.5 text-xs ${corStatus[d.status]}`}>{StatusDocumentoRotulo[d.status]}</span>
                </td>
                <td className="px-3 py-2">
                  <span className="block max-w-56 truncate" title={d.nomeArquivo}>{d.nomeArquivo}</span>
                  <span className="text-xs text-suave">{tamanho(d.tamanho)}</span>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {dataHora(d.criadoEm)}
                  <span className="block text-xs text-suave">{d.enviadoPor}</span>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button type="button" className="text-suave hover:underline" onClick={() => download.mutate(d)}>Baixar</button>
                  {podeEditar && (
                    <button type="button" className="ml-3 text-suave hover:underline" onClick={() => setEditando(d)}>Editar</button>
                  )}
                </td>
              </tr>
            ))}
            {e.documentos.length === 0 && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-suave">Nenhum documento anexado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <MensagemErro erro={download.error} />

      {editando && <EditarDocumento eventoId={e.id} doc={editando} aoSalvar={atualizar} aoFechar={() => setEditando(null)} />}
    </div>
  );
}

function EditarDocumento({
  eventoId,
  doc,
  aoSalvar,
  aoFechar,
}: {
  eventoId: number;
  doc: EventoDocumento;
  aoSalvar: (e: Evento) => void;
  aoFechar: () => void;
}) {
  const [form, setForm] = useState({ nome: doc.nome, comentario: doc.comentario ?? '', status: doc.status });
  const salvar = useMutation({
    mutationFn: () =>
      enviar<Evento>(`/eventos/${eventoId}/documentos/${doc.id}`, 'PATCH', { ...form, comentario: form.comentario.trim() || null }),
    onSuccess: (e) => {
      aoSalvar(e);
      aoFechar();
    },
  });
  return (
    <Modal titulo={`Documento: ${doc.nome}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          salvar.mutate();
        }}
      >
        <Campo label="Nome" value={form.nome} onChange={(ev) => setForm({ ...form, nome: ev.target.value })} maxLength={200} autoFocus />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-suave">Comentário</span>
          <textarea
            rows={4}
            className="min-h-20 rounded border px-2 py-1.5"
            value={form.comentario}
            maxLength={2000}
            onChange={(ev) => setForm({ ...form, comentario: ev.target.value })}
          />
        </label>
        <Selecao label="Status" value={form.status} onChange={(ev) => setForm({ ...form, status: ev.target.value as StatusDocumento })}>
          {Object.entries(StatusDocumentoRotulo).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </Selecao>
        <p className="text-xs text-suave">Documentos não são apagados: marque como Recusado e anexe a versão certa.</p>
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={!form.nome.trim() || salvar.isPending}>Salvar</Botao>
        </div>
      </form>
    </Modal>
  );
}
