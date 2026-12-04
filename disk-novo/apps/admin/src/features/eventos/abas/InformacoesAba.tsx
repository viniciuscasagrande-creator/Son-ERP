import { useState } from 'react';
import { EditorTexto } from '../../../components/EditorTexto';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Secao, ouNulo, useSalvarEvento } from './comum';

const textos = [
  { campo: 'avisoVenda', rotulo: 'Aviso de venda', dica: 'Mostrado ao cliente antes de comprar.' },
  { campo: 'politicaEntrega', rotulo: 'Políticas de entrega' },
  { campo: 'promocao1', rotulo: 'Promoção 1' },
  { campo: 'promocao2', rotulo: 'Promoção 2' },
  { campo: 'avisoBordero', rotulo: 'Aviso de borderô', dica: 'Sai impresso no borderô (fase 10).' },
  { campo: 'obsInternas', rotulo: 'Observações internas', dica: 'Só a equipe vê. Não aparece no site.' },
] as const;

type CampoTexto = (typeof textos)[number]['campo'];

export function InformacoesAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const [descricao, setDescricao] = useState(e.descricao ?? '');
  const [t, setT] = useState<Record<CampoTexto, string>>(
    () => Object.fromEntries(textos.map((x) => [x.campo, e[x.campo] ?? ''])) as Record<CampoTexto, string>,
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar.mutate({ descricao: ouNulo(descricao), ...Object.fromEntries(textos.map((x) => [x.campo, ouNulo(t[x.campo])])) });
      }}
    >
      <Secao titulo="Descrição" dica="Texto da página do evento no site.">
        <EditorTexto valor={descricao} aoMudar={setDescricao} desabilitado={!podeEditar} />
      </Secao>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {textos.map((x) => (
          <label key={x.campo} className="flex flex-col gap-1 text-sm">
            <span>
              {x.rotulo}
              {'dica' in x && <span className="ml-1 text-xs text-suave">· {x.dica}</span>}
            </span>
            <textarea
              className="min-h-24 rounded border px-2 py-1.5 disabled:bg-realce"
              value={t[x.campo]}
              disabled={!podeEditar}
              onChange={(ev) => setT({ ...t, [x.campo]: ev.target.value })}
            />
          </label>
        ))}
      </div>
      <BarraSalvar podeEditar={podeEditar} salvando={salvar.isPending} salvo={salvar.salvo} erro={salvar.error} />
    </form>
  );
}
