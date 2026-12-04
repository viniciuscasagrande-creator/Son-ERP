import { useState } from 'react';
import { gerarSlug, slugValido } from '@disk/shared';
import { deInputDataHora, paraInputDataHora } from '../../../lib/datas';
import { Botao, Campo } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Marcar, Secao, ouNulo, useSalvarEvento } from './comum';
import { ListaComDataLimite, type Selecionados } from './ListaComDataLimite';

export function SiteAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const ro = !podeEditar;
  const [f, setF] = useState({
    slug: e.slug,
    videoUrl: e.videoUrl ?? '',
    acessoSomentePorLink: e.acessoSomentePorLink,
    preVendaAtiva: e.preVendaAtiva,
    preVendaMascara: e.preVendaMascara ?? '',
    preVendaFim: paraInputDataHora(e.preVendaFim),
  });
  const [modos, setModos] = useState<Selecionados>(
    new Map(e.modosEntrega.map((m) => [m.modoEntrega.id, paraInputDataHora(m.dataLimite)])),
  );
  const slugOk = slugValido(f.slug);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar.mutate({
          ...f,
          videoUrl: ouNulo(f.videoUrl),
          preVendaMascara: ouNulo(f.preVendaMascara),
          preVendaFim: deInputDataHora(f.preVendaFim),
          modosEntrega: [...modos].map(([id, data]) => ({ id, dataLimite: deInputDataHora(data) })),
        });
      }}
    >
      <Secao titulo="Endereço e divulgação">
        <fieldset disabled={ro} className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <Campo
              label="Nome amigável (endereço no site)"
              value={f.slug}
              onChange={(ev) => setF({ ...f, slug: ev.target.value.toLowerCase().replace(/\s+/g, '-') })}
              erro={slugOk ? undefined : 'Só letras minúsculas sem acento, números e hífen'}
            />
            <p className="mt-1 flex items-center gap-2 text-xs text-suave">
              /evento/{f.slug || '...'}
              {!ro && (
                <Botao type="button" variante="secundario" className="px-2! py-0.5! text-xs" onClick={() => setF({ ...f, slug: gerarSlug(e.nome) })}>
                  Gerar pelo nome
                </Botao>
              )}
            </p>
          </div>
          <Campo label="Vídeo (link do YouTube ou código)" value={f.videoUrl} onChange={(ev) => setF({ ...f, videoUrl: ev.target.value })} />
          <div className="md:col-span-2">
            <Marcar
              rotulo="Acesso somente por link"
              dica="O evento não aparece nas listas e buscas do site; só abre quem tiver o endereço."
              marcado={f.acessoSomentePorLink}
              aoMudar={(v) => setF({ ...f, acessoSomentePorLink: v })}
              desabilitado={ro}
            />
          </div>
        </fieldset>
        <p className="mt-2 text-xs text-suave">Banners e ícones do site entram com as imagens (fase 4b).</p>
      </Secao>

      <Secao titulo="Pré-venda" dica="Venda antecipada só para quem tem o código (ex.: fã-clube, cartão parceiro).">
        <fieldset disabled={ro} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex items-end pb-1.5">
            <Marcar rotulo="Pré-venda ativa" marcado={f.preVendaAtiva} aoMudar={(v) => setF({ ...f, preVendaAtiva: v })} desabilitado={ro} />
          </div>
          <Campo
            label="Máscara do código"
            value={f.preVendaMascara}
            placeholder="Ex.: 9999-AAAA"
            onChange={(ev) => setF({ ...f, preVendaMascara: ev.target.value })}
          />
          <Campo label="Fim da pré-venda" type="datetime-local" value={f.preVendaFim} onChange={(ev) => setF({ ...f, preVendaFim: ev.target.value })} />
        </fieldset>
      </Secao>

      <Secao titulo="Modos de entrega" dica="Como o cliente recebe o ingresso. Data limite opcional (ex.: entrega em casa até 5 dias antes).">
        <ListaComDataLimite rota="/modos-entrega" ligados={e.modosEntrega.map((m) => m.modoEntrega)} selecionados={modos} aoMudar={setModos} ro={ro} />
      </Secao>

      <BarraSalvar podeEditar={podeEditar} salvando={salvar.isPending} salvo={salvar.salvo} erro={salvar.error} desabilitado={!slugOk} />
    </form>
  );
}
