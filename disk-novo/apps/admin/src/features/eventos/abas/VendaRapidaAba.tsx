import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatarDinheiro } from '@disk/shared';
import { api } from '../../../lib/api';
import { Botao, MensagemErro, Selecao } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import { Secao } from './comum';
import { useAlterarEstrutura, useEstrutura, usePodeNaEstrutura } from '../estrutura/useEstrutura';
import { caminhoArea, emOrdemDeArvore, type Estrutura, type LinhaPreco } from '../estrutura/tipos';

interface Item {
  areaId: number;
  modalidadeId: number;
}

export function VendaRapidaAba({ evento: e }: AbaEventoProps) {
  const estrutura = useEstrutura(e.id);
  const pode = usePodeNaEstrutura(e);
  if (!estrutura.data) return <MensagemErro erro={estrutura.error} />;
  return <Editor key={JSON.stringify(estrutura.data.vendaRapida)} eventoId={e.id} est={estrutura.data} podeEditar={pode.vendaRapida} />;
}

function Editor({ eventoId, est, podeEditar }: { eventoId: number; est: Estrutura; podeEditar: boolean }) {
  const alterar = useAlterarEstrutura(eventoId);
  const [itens, setItens] = useState<Item[]>(est.vendaRapida.map((v) => ({ areaId: v.areaId, modalidadeId: v.eventoModalidadeId })));
  const [areaId, setAreaId] = useState(0);
  const [modalidadeId, setModalidadeId] = useState(0);
  const bilheteria = est.pontosVenda.find((p) => p.tipo === 'BILHETERIA_LOCAL') ?? est.pontosVenda.find((p) => p.tipo === 'LOJA') ?? est.pontosVenda[0];
  const [ponto, setPonto] = useState(bilheteria?.id ?? 0);
  const precos = useQuery({
    queryKey: ['precos', eventoId, ponto],
    enabled: !!ponto,
    queryFn: () => api<{ linhas: LinhaPreco[] }>(`/eventos/${eventoId}/precos?pontoVendaId=${ponto}`),
  });

  const folhas = emOrdemDeArvore(est.areas).filter(({ area }) => area.folha).map(({ area }) => area);
  const area = (id: number) => est.areas.find((a) => a.id === id);
  const modalidade = (id: number) => est.modalidades.find((m) => m.id === id);
  const comPreco = (aid: number) => est.modalidades.filter((m) => area(aid)?.precos.some((p) => p.eventoModalidadeId === m.id));
  const linha = (i: Item) => precos.data?.linhas.find((l) => l.areaId === i.areaId && l.modalidadeId === i.modalidadeId);
  const repetido = itens.some((i) => i.areaId === areaId && i.modalidadeId === modalidadeId);
  const mudou = JSON.stringify(itens) !== JSON.stringify(est.vendaRapida.map((v) => ({ areaId: v.areaId, modalidadeId: v.eventoModalidadeId })));

  const mover = (de: number, para: number) => {
    if (para < 0 || para >= itens.length) return;
    const nova = [...itens];
    [nova[de], nova[para]] = [nova[para], nova[de]];
    setItens(nova);
  };

  return (
    <div className="flex flex-col gap-4">
      <Secao titulo="Botões da venda rápida" dica="Atalhos da tela de bilheteria (fase 6): cada botão vende uma área numa modalidade, na ordem abaixo.">
        {itens.length === 0 && <p className="text-sm text-suave">Nenhum botão.</p>}
        <ol className="flex flex-col divide-y">
          {itens.map((i, pos) => (
            <li key={`${i.areaId}-${i.modalidadeId}`} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-6 text-right text-suave tabular-nums">{pos + 1}.</span>
              <span className={`h-3 w-3 shrink-0 rounded-sm ${area(i.areaId)?.cor ? "" : "invisible"}`} style={area(i.areaId)?.cor ? { backgroundColor: area(i.areaId)!.cor! } : undefined} />
              <span>
                {area(i.areaId) ? caminhoArea(est.areas, area(i.areaId)!) : '?'} · <strong>{modalidade(i.modalidadeId)?.nome}</strong>
              </span>
              {podeEditar && (
                <span className="ml-auto flex items-center gap-3">
                  <button type="button" className="text-suave hover:text-texto disabled:opacity-30" disabled={pos === 0} onClick={() => mover(pos, pos - 1)}>Subir</button>
                  <button type="button" className="text-suave hover:text-texto disabled:opacity-30" disabled={pos === itens.length - 1} onClick={() => mover(pos, pos + 1)}>Descer</button>
                  <button type="button" className="text-suave hover:text-perigo" onClick={() => setItens(itens.filter((_, x) => x !== pos))}>Remover</button>
                </span>
              )}
            </li>
          ))}
        </ol>
        {podeEditar && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="w-72">
              <Selecao
                label="Área"
                value={areaId}
                onChange={(ev) => {
                  setAreaId(Number(ev.target.value));
                  setModalidadeId(0);
                }}
              >
                <option value={0}>Selecione...</option>
                {folhas.map((a) => <option key={a.id} value={a.id}>{caminhoArea(est.areas, a)}</option>)}
              </Selecao>
            </div>
            <div className="w-56">
              <Selecao label="Modalidade" value={modalidadeId} disabled={!areaId} onChange={(ev) => setModalidadeId(Number(ev.target.value))}>
                <option value={0}>Selecione...</option>
                {comPreco(areaId).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </Selecao>
            </div>
            <Botao
              type="button"
              variante="secundario"
              disabled={!areaId || !modalidadeId || repetido}
              onClick={() => {
                setItens([...itens, { areaId, modalidadeId }]);
                setModalidadeId(0);
              }}
            >
              Adicionar
            </Botao>
            {areaId > 0 && comPreco(areaId).length === 0 && <span className="text-xs text-aviso">Esta área ainda não tem preços (aba Estrutura).</span>}
          </div>
        )}
        {folhas.length === 0 && <p className="mt-2 text-xs text-suave">Crie as áreas e os preços na aba Estrutura.</p>}
      </Secao>

      {itens.length > 0 && (
        <Secao titulo="Prévia" dica="Como os botões vão aparecer na bilheteria, com o preço final do ponto de venda escolhido.">
          <div className="mb-3 w-64">
            <Selecao label="Ponto de venda" value={ponto} onChange={(ev) => setPonto(Number(ev.target.value))}>
              {est.pontosVenda.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Selecao>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {itens.map((i) => {
              const l = linha(i);
              const a = area(i.areaId);
              return (
                <div
                  key={`${i.areaId}-${i.modalidadeId}`}
                  className={`rounded border border-l-4 bg-superficie p-3 text-sm ${l && !l.vendavel ? 'opacity-50' : ''}`}
                  style={a?.cor ? { borderLeftColor: a.cor } : undefined}
                >
                  <p className="truncate font-medium">{a?.nome}</p>
                  <p className="text-suave">{modalidade(i.modalidadeId)?.nome}</p>
                  <p className="mt-1 text-base font-semibold tabular-nums">{l ? formatarDinheiro(l.total) : '—'}</p>
                </div>
              );
            })}
          </div>
        </Secao>
      )}

      {podeEditar && (
        <div className="sticky bottom-0 flex flex-col gap-2 border-t bg-fundo py-3">
          <MensagemErro erro={alterar.error} />
          <div>
            <Botao
              type="button"
              disabled={!mudou || alterar.isPending}
              onClick={() => alterar.mutate({ caminho: '/venda-rapida', metodo: 'PUT', corpo: { itens } })}
            >
              {alterar.isPending ? 'Salvando...' : 'Salvar'}
            </Botao>
          </div>
        </div>
      )}
    </div>
  );
}
