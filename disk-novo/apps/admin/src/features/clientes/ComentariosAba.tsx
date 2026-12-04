import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { enviar } from '../../lib/api';
import { Botao, dataHora, MensagemErro } from '../../components/ui';
import type { Cliente, Comentario } from './tipos';

/** Anotações do atendimento. Não se editam nem apagam: ficam como histórico. */
export function ComentariosAba({ cliente, podeEditar }: { cliente: Cliente; podeEditar: boolean }) {
  const qc = useQueryClient();
  const [texto, setTexto] = useState('');

  const comentar = useMutation({
    mutationFn: () => enviar<Comentario>(`/clientes/${cliente.id}/comentarios`, 'POST', { texto }),
    onSuccess: (novo) => {
      qc.setQueryData<Cliente>(['cliente', cliente.id], (c) =>
        c ? { ...c, comentarios: [novo, ...c.comentarios] } : c,
      );
      setTexto('');
    },
  });

  return (
    <div className="flex flex-col gap-4">
      {podeEditar && (
        <form
          className="flex flex-col gap-2 rounded border bg-superficie p-4"
          onSubmit={(e) => {
            e.preventDefault();
            comentar.mutate();
          }}
        >
          <label className="text-sm font-medium" htmlFor="novo-comentario">Novo comentário</label>
          <textarea
            id="novo-comentario"
            className="min-h-24 rounded border px-2 py-1.5 text-sm"
            maxLength={2000}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Ex.: cliente ligou pedindo segunda via do ingresso"
          />
          <MensagemErro erro={comentar.error} />
          <div>
            <Botao disabled={!texto.trim() || comentar.isPending}>Adicionar comentário</Botao>
          </div>
        </form>
      )}

      {cliente.comentarios.length === 0 ? (
        <p className="text-sm text-suave">Nenhum comentário.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {cliente.comentarios.map((c) => (
            <li key={c.id} className="rounded border bg-superficie p-3">
              <div className="text-xs text-suave">
                {c.usuario.nome} · {dataHora(c.criadoEm)}
              </div>
              <p className="mt-1 text-sm whitespace-pre-wrap">{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
