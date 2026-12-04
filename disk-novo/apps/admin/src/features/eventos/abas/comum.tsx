import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { enviar } from '../../../lib/api';
import { Botao, MensagemErro } from '../../../components/ui';
import type { Evento } from '../tipos';

/** Salva parte do evento (PATCH) e atualiza a tela com o evento devolvido. */
export function useSalvarEvento(id: number) {
  const qc = useQueryClient();
  const [salvo, setSalvo] = useState(false);
  const m = useMutation({
    mutationFn: (parcial: Record<string, unknown>) => enviar<Evento>(`/eventos/${id}`, 'PATCH', parcial),
    onMutate: () => setSalvo(false),
    onSuccess: (e) => {
      qc.setQueryData(['evento', id], e);
      qc.invalidateQueries({ queryKey: ['eventos'] });
      qc.invalidateQueries({ queryKey: ['auditoria', 'Evento', id] });
      setSalvo(true);
    },
  });
  return { ...m, salvo };
}

/** Rodapé fixo com o botão salvar da aba. */
export function BarraSalvar({
  podeEditar,
  salvando,
  salvo,
  erro,
  desabilitado,
}: {
  podeEditar: boolean;
  salvando: boolean;
  salvo: boolean;
  erro: unknown;
  desabilitado?: boolean;
}) {
  if (!podeEditar) return null;
  return (
    <div className="sticky bottom-0 mt-4 flex flex-col gap-2 border-t bg-fundo py-3">
      <MensagemErro erro={erro} />
      <div className="flex items-center gap-3">
        <Botao disabled={salvando || desabilitado}>{salvando ? 'Salvando...' : 'Salvar'}</Botao>
        {salvo && <span className="text-sm text-sucesso">Salvo.</span>}
      </div>
    </div>
  );
}

export function Secao({ titulo, children, dica }: { titulo: string; children: ReactNode; dica?: string }) {
  return (
    <section className="rounded border bg-superficie p-4">
      <h2 className="font-medium">{titulo}</h2>
      {dica && <p className="mt-0.5 text-xs text-suave">{dica}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function Marcar({
  rotulo,
  marcado,
  aoMudar,
  desabilitado,
  dica,
}: {
  rotulo: ReactNode;
  marcado: boolean;
  aoMudar: (v: boolean) => void;
  desabilitado?: boolean;
  dica?: string;
}) {
  return (
    <label className="flex items-start gap-2 py-0.5 text-sm">
      <input type="checkbox" className="mt-0.5" checked={marcado} disabled={desabilitado} onChange={(e) => aoMudar(e.target.checked)} />
      <span>
        {rotulo}
        {dica && <span className="block text-xs text-suave">{dica}</span>}
      </span>
    </label>
  );
}

/** Texto vazio vira null para a API. */
export const ouNulo = (v: string) => (v.trim() ? v : null);
