import { useCadastro } from '../useCadastro';

/** id → data limite no formato do input ('' = sem limite). Só os marcados estão no mapa. */
export type Selecionados = Map<number, string>;

/** Lista de marcar com data limite opcional (formas de pagamento e modos de entrega do evento). */
export function ListaComDataLimite({
  rota,
  ligados,
  selecionados,
  aoMudar,
  ro,
}: {
  rota: string;
  /** Itens já ligados ao evento (aparecem mesmo se inativos no cadastro). */
  ligados: { id: number; nome: string }[];
  selecionados: Selecionados;
  aoMudar: (s: Selecionados) => void;
  ro: boolean;
}) {
  const ativos = useCadastro(rota);
  const opcoes = [...(ativos.data ?? []).map((i) => ({ id: i.id, nome: i.nome, ativo: true }))];
  ligados.forEach((l) => {
    if (!opcoes.some((o) => o.id === l.id)) opcoes.push({ ...l, ativo: false });
  });

  const alterar = (id: number, marcado: boolean, data = '') => {
    const n = new Map(selecionados);
    if (marcado) n.set(id, data);
    else n.delete(id);
    aoMudar(n);
  };

  return (
    <div className="flex flex-col gap-1.5">
      {opcoes.map((o) => {
        const marcado = selecionados.has(o.id);
        return (
          <div key={o.id} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex min-w-44 items-center gap-2">
              <input type="checkbox" checked={marcado} disabled={ro} onChange={(e) => alterar(o.id, e.target.checked)} />
              {o.nome}
              {!o.ativo && <span className="text-xs text-suave">(inativo)</span>}
            </label>
            {marcado && (
              <label className="flex items-center gap-1 text-xs text-suave">
                até
                <input
                  type="datetime-local"
                  className="rounded border px-2 py-1 text-sm text-texto disabled:bg-realce"
                  value={selecionados.get(o.id) ?? ''}
                  disabled={ro}
                  onChange={(e) => alterar(o.id, true, e.target.value)}
                />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}
