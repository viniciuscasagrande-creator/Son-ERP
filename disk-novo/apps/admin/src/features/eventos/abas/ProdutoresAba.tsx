import { useState } from 'react';
import { useCadastro } from '../useCadastro';
import { Botao, Selecao } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Secao, useSalvarEvento } from './comum';

interface Ligado {
  id: number;
  nome: string;
  principal: boolean;
}

export function ProdutoresAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const produtores = useCadastro('/produtores');
  const nomeProdutor = (p: { [campo: string]: unknown }) => `${String(p.nomeFantasia)}${p.sigla ? ` (${String(p.sigla)})` : ''}`;
  const [lista, setLista] = useState<Ligado[]>(
    e.produtores.map((p) => ({ id: p.produtor.id, nome: nomeProdutor(p.produtor), principal: p.principal })),
  );
  const [adicionar, setAdicionar] = useState('');
  const disponiveis = (produtores.data ?? []).filter((p) => !lista.some((l) => l.id === p.id));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar.mutate({ produtores: lista.map((l) => ({ id: l.id, principal: l.principal })) });
      }}
    >
      <Secao titulo="Produtores do evento" dica="O principal recebe o repasse e aparece no borderô. Os responsáveis com permissões por evento entram na fase 4b.">
        {lista.length === 0 && <p className="text-sm text-suave">Nenhum produtor ligado a este evento.</p>}
        <div className="flex flex-col divide-y">
          {lista.map((l) => (
            <div key={l.id} className="flex items-center gap-3 py-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="principal"
                  checked={l.principal}
                  disabled={!podeEditar}
                  onChange={() => setLista(lista.map((x) => ({ ...x, principal: x.id === l.id })))}
                />
                <span className={l.principal ? 'font-medium' : ''}>{l.nome}</span>
              </label>
              {l.principal && <span className="rounded bg-realce px-1.5 py-0.5 text-xs text-suave">principal</span>}
              {podeEditar && (
                <button
                  type="button"
                  className="ml-auto text-xs text-suave hover:text-perigo"
                  onClick={() => {
                    const resto = lista.filter((x) => x.id !== l.id);
                    if (l.principal && resto.length) resto[0] = { ...resto[0], principal: true };
                    setLista(resto);
                  }}
                >
                  Remover
                </button>
              )}
            </div>
          ))}
        </div>
        {podeEditar && (
          <div className="mt-3 flex items-end gap-2">
            <div className="w-72">
              <Selecao label="Adicionar produtor" value={adicionar} onChange={(ev) => setAdicionar(ev.target.value)}>
                <option value="">Selecione...</option>
                {disponiveis.map((p) => <option key={p.id} value={p.id}>{nomeProdutor(p)}</option>)}
              </Selecao>
            </div>
            <Botao
              type="button"
              variante="secundario"
              disabled={!adicionar}
              onClick={() => {
                const p = produtores.data?.find((x) => x.id === Number(adicionar));
                if (!p) return;
                setLista([...lista, { id: p.id, nome: nomeProdutor(p), principal: lista.length === 0 }]);
                setAdicionar('');
              }}
            >
              Adicionar
            </Botao>
          </div>
        )}
        {produtores.data?.length === 0 && (
          <p className="mt-2 text-xs text-aviso">Nenhum produtor cadastrado. Cadastre em Configuração &gt; Produtores.</p>
        )}
      </Secao>
      <BarraSalvar podeEditar={podeEditar} salvando={salvar.isPending} salvo={salvar.salvo} erro={salvar.error} />
    </form>
  );
}
