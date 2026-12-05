import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatarDinheiro } from '@disk/shared';
import { api, enviar, type Pagina } from '../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Selecao } from '../../components/ui';
import { StatusPedidoSelo } from '../vendas/StatusPedidoSelo';
import type { Pedido } from '../vendas/tipos';
import type { EventoTicket, LoteTicket, PainelTicket, TipoTicket } from './tipos';

const textos = {
  CORTESIA: { destinatario: 'Para quem é *', exemplo: 'Ex.: Rádio Cidade FM, imprensa, produção', botao: 'Emitir cortesias', lista: 'Cortesias emitidas' },
  PROMOTOR: { destinatario: 'Promotor *', exemplo: 'Nome do promotor que leva os tickets', botao: 'Emitir tickets para o promotor', lista: 'Lotes de promotor' },
};

/**
 * Emissão de cortesias (sem valor, saem como Inteira) ou de tickets de promotor (consignados, pelo
 * preço da modalidade). Os dois baixam o estoque da área; depois de emitir, abre o lote para imprimir.
 */
export function EmitirTickets({ tipo }: { tipo: TipoTicket }) {
  const navegar = useNavigate();
  const qc = useQueryClient();
  const t = textos[tipo];
  const [busca, setBusca] = useState('');
  const [eventoId, setEventoId] = useState<number | null>(null);
  const [destinatario, setDestinatario] = useState('');
  const [motivo, setMotivo] = useState('');
  const [pontoVendaId, setPontoVendaId] = useState('');
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [nomes, setNomes] = useState<Record<string, string[]>>({});
  const [pagina, setPagina] = useState(1);

  const eventos = useQuery({
    queryKey: ['ticket-eventos', tipo, busca],
    placeholderData: keepPreviousData,
    queryFn: () => api<EventoTicket[]>(`/ticket/eventos?tipo=${tipo}&busca=${encodeURIComponent(busca)}`),
  });
  const painel = useQuery({
    queryKey: ['ticket-painel', tipo, eventoId],
    enabled: !!eventoId,
    queryFn: () => api<PainelTicket>(`/ticket/eventos/${eventoId}?tipo=${tipo}`),
  });
  const lotes = useQuery({
    queryKey: ['ticket-lotes', tipo, eventoId, pagina],
    placeholderData: keepPreviousData,
    queryFn: () => api<Pagina<LoteTicket>>(`/ticket/lotes?tipo=${tipo}&page=${pagina}&pageSize=20${eventoId ? `&eventoId=${eventoId}` : ''}`),
  });

  // Linhas do formulário: cortesia = uma por área; promotor = uma por área e modalidade com preço.
  const linhas = useMemo(() => {
    const p = painel.data;
    if (!p) return [];
    if (tipo === 'CORTESIA') return p.areas.map((a) => ({ chave: `${a.id}`, area: a, modalidade: null as null | { id: number; nome: string }, valor: 0 }));
    return p.areas.flatMap((a) =>
      p.modalidades
        .filter((m) => a.precos.some((x) => x.modalidadeId === m.id))
        .map((m) => ({ chave: `${a.id}-${m.id}`, area: a, modalidade: { id: m.id, nome: m.nome }, valor: a.precos.find((x) => x.modalidadeId === m.id)!.valor })),
    );
  }, [painel.data, tipo]);

  const escolhidas = linhas.filter((l) => (qtd[l.chave] ?? 0) > 0);
  const quantidade = escolhidas.reduce((s, l) => s + qtd[l.chave], 0);
  const total = escolhidas.reduce((s, l) => s + qtd[l.chave] * l.valor, 0);
  const faltaNome = escolhidas.some((l) => l.area.nominal && Array.from({ length: qtd[l.chave] }, (_, i) => nomes[l.chave]?.[i]?.trim()).some((n) => !n));
  const pontoPadrao = painel.data?.evento.pontosVenda.find((p) => p.tipo !== 'ONLINE') ?? painel.data?.evento.pontosVenda[0];

  const emitir = useMutation({
    mutationFn: () =>
      enviar<Pedido>(tipo === 'CORTESIA' ? '/ticket/cortesias' : '/ticket/promotor', 'POST', {
        eventoId,
        destinatario,
        ...(tipo === 'CORTESIA' && motivo.trim() ? { motivo } : {}),
        ...(pontoVendaId ? { pontoVendaId: Number(pontoVendaId) } : {}),
        itens: escolhidas.map((l) => ({
          areaId: l.area.id,
          ...(l.modalidade ? { modalidadeId: l.modalidade.id } : {}),
          quantidade: qtd[l.chave],
          ...(l.area.nominal ? { titulares: Array.from({ length: qtd[l.chave] }, (_, i) => ({ nome: nomes[l.chave]?.[i] ?? '' })) } : {}),
        })),
      }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['ticket-lotes'] });
      qc.invalidateQueries({ queryKey: ['ticket-painel'] });
      navegar(`/ticket/lotes/${p.id}?emitido=1`);
    },
  });

  const mudarQtd = (chave: string, v: string, max: number) => {
    const n = Math.max(0, Math.min(Number(v.replace(/\D/g, '')) || 0, max));
    setQtd({ ...qtd, [chave]: n });
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded border bg-superficie p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_2fr]">
          <Campo label="Buscar evento" placeholder="Nome do evento" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <Selecao
            label="Evento"
            value={eventoId ?? ''}
            onChange={(e) => {
              setEventoId(e.target.value ? Number(e.target.value) : null);
              setQtd({});
              setNomes({});
              setPontoVendaId('');
              setPagina(1);
            }}
          >
            <option value="">{eventos.data?.length ? 'Selecione o evento...' : 'Nenhum evento disponível'}</option>
            {eventos.data?.map((ev) => (
              <option key={ev.id} value={ev.id}>
                #{ev.id} · {ev.nome} · {dataHora(ev.dataShow)} · {ev.local.nome}
              </option>
            ))}
          </Selecao>
        </div>
        <MensagemErro erro={eventos.error ?? painel.error} />

        {painel.data && (
          <form
            className="mt-4 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              emitir.mutate();
            }}
          >
            <div className="overflow-x-auto rounded border">
              <table className="w-full text-left text-sm">
                <thead className="bg-realce text-suave">
                  <tr>
                    <th className="px-3 py-2 font-medium">Área</th>
                    {tipo === 'PROMOTOR' && <th className="px-3 py-2 font-medium">Modalidade</th>}
                    {tipo === 'PROMOTOR' && <th className="px-3 py-2 font-medium">Valor</th>}
                    <th className="px-3 py-2 font-medium">Disponível</th>
                    <th className="w-32 px-3 py-2 font-medium">Quantidade</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => (
                    <tr key={l.chave} className="border-t align-top">
                      <td className="px-3 py-2">
                        <span className="inline-flex items-center gap-2">
                          {l.area.cor && <span className="h-3 w-3 rounded-full" style={{ background: l.area.cor }} />}
                          {l.area.nome}
                        </span>
                        {l.area.nominal && <span className="ml-2 text-xs text-suave">nominal</span>}
                        {l.area.bloqueada && <span className="ml-2 text-xs text-aviso">bloqueada para venda</span>}
                        {l.area.nominal && (qtd[l.chave] ?? 0) > 0 && (
                          <div className="mt-2 flex flex-col gap-1">
                            {Array.from({ length: qtd[l.chave] }, (_, i) => (
                              <input
                                key={i}
                                className="rounded border bg-superficie px-2 py-1"
                                placeholder={`Nome do titular ${i + 1}`}
                                value={nomes[l.chave]?.[i] ?? ''}
                                onChange={(e) => {
                                  const lista = [...(nomes[l.chave] ?? [])];
                                  lista[i] = e.target.value;
                                  setNomes({ ...nomes, [l.chave]: lista });
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </td>
                      {tipo === 'PROMOTOR' && <td className="px-3 py-2">{l.modalidade?.nome}</td>}
                      {tipo === 'PROMOTOR' && <td className="px-3 py-2">{formatarDinheiro(l.valor)}</td>}
                      <td className={`px-3 py-2 ${l.area.disponivel === 0 ? 'text-perigo' : ''}`}>{l.area.disponivel}</td>
                      <td className="px-3 py-2">
                        <input
                          inputMode="numeric"
                          aria-label={`Quantidade ${l.area.nome}${l.modalidade ? ` ${l.modalidade.nome}` : ''}`}
                          className="w-24 rounded border bg-superficie px-2 py-1"
                          value={qtd[l.chave] || ''}
                          placeholder="0"
                          disabled={l.area.disponivel === 0}
                          onChange={(e) => mudarQtd(l.chave, e.target.value, l.area.disponivel)}
                        />
                      </td>
                    </tr>
                  ))}
                  {linhas.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-suave">
                        {tipo === 'PROMOTOR' ? 'Nenhuma área com preço neste evento.' : 'Nenhuma área neste evento.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <Campo label={t.destinatario} placeholder={t.exemplo} value={destinatario} onChange={(e) => setDestinatario(e.target.value)} maxLength={150} />
              {tipo === 'CORTESIA' && <Campo label="Motivo" placeholder="Opcional (fica no log)" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} />}
              <Selecao label="Ponto de venda" value={pontoVendaId} onChange={(e) => setPontoVendaId(e.target.value)}>
                <option value="">{pontoPadrao ? `${pontoPadrao.nome} (padrão)` : 'Nenhum ponto no evento'}</option>
                {painel.data.evento.pontosVenda
                  .filter((p) => p.id !== pontoPadrao?.id)
                  .map((p) => (
                    <option key={p.id} value={p.id}>{p.nome}</option>
                  ))}
              </Selecao>
            </div>

            <MensagemErro erro={emitir.error} />
            <div className="flex flex-wrap items-center justify-end gap-4">
              <span className="text-sm text-suave">
                {quantidade} ingresso(s)
                {tipo === 'PROMOTOR' && quantidade > 0 && <> · a acertar <strong className="text-texto">{formatarDinheiro(total)}</strong></>}
                {faltaNome && <span className="ml-2 text-aviso">Informe o nome de cada titular nas áreas nominais</span>}
              </span>
              <Botao disabled={!quantidade || destinatario.trim().length < 3 || faltaNome || emitir.isPending}>
                {emitir.isPending ? 'Emitindo...' : t.botao}
              </Botao>
            </div>
          </form>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-semibold">
          {t.lista}
          {painel.data ? <span className="font-normal text-suave"> · {painel.data.evento.nome}</span> : <span className="font-normal text-suave"> · todos os eventos</span>}
        </h2>
        <MensagemErro erro={lotes.error} />
        <div className="overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                {['Código', 'Evento', tipo === 'CORTESIA' ? 'Para quem' : 'Promotor', 'Áreas', 'Ingressos', ...(tipo === 'PROMOTOR' ? ['A acertar'] : []), 'Status', 'Emitido'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lotes.data?.itens.map((l) => (
                <tr key={l.id} className="cursor-pointer border-t hover:bg-realce" onClick={() => navegar(`/ticket/lotes/${l.id}`)}>
                  <td className="px-3 py-2 font-mono">{l.codigo}</td>
                  <td className="px-3 py-2">{l.evento.nome}</td>
                  <td className="px-3 py-2">{l.destinatario}</td>
                  <td className="px-3 py-2">{l.areas}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {l.ingressos.emitidos}
                    <span className="text-suave">
                      {l.ingressos.utilizados > 0 && ` · ${l.ingressos.utilizados} entraram`}
                      {l.ingressos.cancelados > 0 && ` · ${l.ingressos.cancelados} cancelado(s)`}
                    </span>
                  </td>
                  {tipo === 'PROMOTOR' && <td className="px-3 py-2">{formatarDinheiro(l.total)}</td>}
                  <td className="px-3 py-2"><StatusPedidoSelo status={l.status} tipo={tipo} /></td>
                  <td className="px-3 py-2 whitespace-nowrap text-suave">{dataHora(l.criadoEm)} · {l.vendedor?.nome ?? '-'}</td>
                </tr>
              ))}
              {lotes.data?.itens.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-6 text-center text-suave">Nada emitido ainda.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {lotes.data && lotes.data.total > 20 && (
          <div className="mt-2 flex items-center justify-end gap-2 text-sm">
            <Botao variante="secundario" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>Anterior</Botao>
            <span className="text-suave">Página {pagina} de {Math.ceil(lotes.data.total / 20)}</span>
            <Botao variante="secundario" disabled={pagina * 20 >= lotes.data.total} onClick={() => setPagina(pagina + 1)}>Próxima</Botao>
          </div>
        )}
      </section>
    </div>
  );
}
