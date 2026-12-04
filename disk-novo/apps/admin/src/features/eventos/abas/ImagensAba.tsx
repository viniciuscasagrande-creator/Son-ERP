import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { TipoImagemEvento } from '@disk/shared';
import { enviar, enviarArquivo } from '../../../lib/api';
import { Botao, MensagemErro } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import type { Evento, EventoImagem } from '../tipos';
import { Secao } from './comum';

export const urlImagem = (chave: string) => `/api/arquivos/${chave}`;
const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`);

export function ImagensAba({ evento: e, podeEditar }: AbaEventoProps) {
  return (
    <div className="flex flex-col gap-4">
      <ListaImagens
        evento={e}
        tipo="GALERIA"
        titulo="Galeria"
        dica="A imagem principal aparece na vitrine do site e no topo da página do evento. JPG, PNG, WebP ou GIF, até 5 MB."
        podeEditar={podeEditar}
      />
      <ListaImagens
        evento={e}
        tipo="BANNER"
        titulo="Banners"
        dica="Imagens largas para o destaque da página inicial do site (sugestão: 1920 × 600)."
        podeEditar={podeEditar}
      />
    </div>
  );
}

function ListaImagens({
  evento: e,
  tipo,
  titulo,
  dica,
  podeEditar,
}: {
  evento: Evento;
  tipo: TipoImagemEvento;
  titulo: string;
  dica: string;
  podeEditar: boolean;
}) {
  const qc = useQueryClient();
  const entrada = useRef<HTMLInputElement>(null);
  const [progresso, setProgresso] = useState('');
  const imagens = e.imagens.filter((i) => i.tipo === tipo);

  const atualizar = (novo: Evento) => {
    qc.setQueryData(['evento', e.id], novo);
    qc.invalidateQueries({ queryKey: ['auditoria', 'Evento', e.id] });
  };
  const subir = useMutation({
    // Vários arquivos: envia um de cada vez, na ordem escolhida.
    mutationFn: async (arquivos: File[]) => {
      let ultimo: Evento | null = null;
      for (const [i, a] of arquivos.entries()) {
        setProgresso(arquivos.length > 1 ? `Enviando ${i + 1} de ${arquivos.length}...` : 'Enviando...');
        ultimo = await enviarArquivo<Evento>(`/eventos/${e.id}/imagens`, a, { tipo });
        atualizar(ultimo);
      }
      return ultimo;
    },
    onSettled: () => setProgresso(''),
  });
  const acao = useMutation({
    mutationFn: (f: () => Promise<Evento>) => f(),
    onSuccess: atualizar,
  });

  const mover = (img: EventoImagem, passo: number) => {
    const ids = imagens.map((i) => i.id);
    const de = ids.indexOf(img.id);
    const para = de + passo;
    if (para < 0 || para >= ids.length) return;
    [ids[de], ids[para]] = [ids[para], ids[de]];
    acao.mutate(() => enviar<Evento>(`/eventos/${e.id}/imagens/ordem`, 'PUT', { ids }));
  };

  return (
    <Secao titulo={titulo} dica={dica}>
      {imagens.length === 0 && <p className="text-sm text-suave">Nenhuma imagem.</p>}
      <div className={`grid gap-3 ${tipo === 'BANNER' ? 'sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'}`}>
        {imagens.map((img, i) => (
          <figure key={img.id} className={`overflow-hidden rounded border ${img.principal ? 'ring-2 ring-texto' : ''}`}>
            <a href={urlImagem(img.chave)} target="_blank" rel="noreferrer" className="block bg-realce">
              <img
                src={urlImagem(img.chave)}
                alt={img.nomeOriginal}
                loading="lazy"
                className={`w-full object-contain ${tipo === 'BANNER' ? 'aspect-[16/5]' : 'aspect-[4/3]'}`}
              />
            </a>
            <figcaption className="flex flex-col gap-1 p-2 text-xs">
              <span className="truncate font-medium" title={img.nomeOriginal}>{img.nomeOriginal}</span>
              <span className="text-suave">
                {img.largura && img.altura ? `${img.largura} × ${img.altura} · ` : ''}
                {kb(img.tamanho)}
              </span>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {img.principal && <span className="rounded bg-realce px-1.5 py-0.5 text-suave">principal</span>}
                {podeEditar && (
                  <>
                    {tipo === 'GALERIA' && !img.principal && (
                      <button
                        type="button"
                        className="text-suave hover:text-texto hover:underline"
                        onClick={() => acao.mutate(() => enviar<Evento>(`/eventos/${e.id}/imagens/${img.id}`, 'PATCH', { principal: true }))}
                      >
                        Tornar principal
                      </button>
                    )}
                    <span className="ml-auto flex gap-1">
                      <BotaoIcone titulo="Mover para a esquerda" desabilitado={i === 0 || acao.isPending} aoClicar={() => mover(img, -1)}>‹</BotaoIcone>
                      <BotaoIcone titulo="Mover para a direita" desabilitado={i === imagens.length - 1 || acao.isPending} aoClicar={() => mover(img, 1)}>›</BotaoIcone>
                    </span>
                    <button
                      type="button"
                      className="text-suave hover:text-perigo"
                      onClick={() => {
                        if (confirm(`Remover a imagem "${img.nomeOriginal}"?`)) {
                          acao.mutate(() => enviar<Evento>(`/eventos/${e.id}/imagens/${img.id}`, 'DELETE'));
                        }
                      }}
                    >
                      Remover
                    </button>
                  </>
                )}
              </div>
            </figcaption>
          </figure>
        ))}
      </div>
      {podeEditar && (
        <div className="mt-3 flex items-center gap-3">
          <input
            ref={entrada}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            className="hidden"
            onChange={(ev) => {
              const arquivos = [...(ev.target.files ?? [])];
              ev.target.value = '';
              if (arquivos.length) subir.mutate(arquivos);
            }}
          />
          <Botao type="button" variante="secundario" disabled={subir.isPending} onClick={() => entrada.current?.click()}>
            {tipo === 'BANNER' ? 'Enviar banner' : 'Enviar imagens'}
          </Botao>
          {progresso && <span className="text-sm text-suave">{progresso}</span>}
        </div>
      )}
      <MensagemErro erro={subir.error ?? acao.error} />
    </Secao>
  );
}

function BotaoIcone({
  titulo,
  desabilitado,
  aoClicar,
  children,
}: {
  titulo: string;
  desabilitado: boolean;
  aoClicar: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      disabled={desabilitado}
      onClick={aoClicar}
      className="h-5 w-5 rounded border text-sm leading-none text-suave hover:bg-realce hover:text-texto disabled:opacity-30"
    >
      {children}
    </button>
  );
}
