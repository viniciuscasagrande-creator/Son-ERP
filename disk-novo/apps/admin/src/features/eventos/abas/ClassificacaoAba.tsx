import { useState } from 'react';
import { useCadastro } from '../useCadastro';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Marcar, Secao, useSalvarEvento } from './comum';

export function ClassificacaoAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const generos = useCadastro('/generos');
  const [sel, setSel] = useState(new Set(e.generos.map((g) => g.genero.id)));
  const opcoes = [...(generos.data ?? [])];
  e.generos.forEach(({ genero }) => {
    if (!opcoes.some((o) => o.id === genero.id)) opcoes.push({ ...genero, ativo: false });
  });

  return (
    <form className="flex flex-col gap-4" onSubmit={(ev) => { ev.preventDefault(); salvar.mutate({ generos: [...sel] }); }}>
      <Secao titulo="Gêneros" dica="Usados na busca e nos filtros do site. Cadastre novos em Configuração > Gêneros.">
        <div className="grid grid-cols-2 gap-x-4 md:grid-cols-4">
          {opcoes.map((g) => (
            <Marcar
              key={g.id}
              rotulo={<>{g.nome}{!g.ativo && <span className="text-xs text-suave"> (inativo)</span>}</>}
              marcado={sel.has(g.id)}
              desabilitado={!podeEditar}
              aoMudar={(v) => {
                const n = new Set(sel);
                if (v) n.add(g.id);
                else n.delete(g.id);
                setSel(n);
              }}
            />
          ))}
        </div>
      </Secao>
      <BarraSalvar podeEditar={podeEditar} salvando={salvar.isPending} salvo={salvar.salvo} erro={salvar.error} />
    </form>
  );
}
