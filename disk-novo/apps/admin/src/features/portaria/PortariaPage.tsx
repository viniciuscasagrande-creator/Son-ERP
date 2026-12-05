import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { TipoIngressoRotulo, type TipoIngresso } from '@disk/shared';
import { api, enviar, ErroApi } from '../../lib/api';
import { useSessao, useTemPermissao } from '../../lib/sessao';
import { Logo } from '../../components/Logo';
import { SeletorTema } from '../../components/SeletorTema';
import { Botao, dataHora, MensagemErro } from '../../components/ui';
import type { EventoPortaria, ListaOffline, RespostaLeitura, ResumoPortaria } from '../ticket/tipos';
import { LeitorCamera } from './LeitorCamera';
import { filaOffline, lerOffline, listaOffline, salvarFila, salvarLista } from './offline';

const CHAVE_EVENTO = 'disk.portaria.evento';

/**
 * Portaria em tela cheia (celular ou computador com leitor USB). O leitor USB "digita" o QR e um Enter
 * no campo, que fica sempre em foco; no celular, a câmera lê o QR. Sem internet, valida pela lista baixada.
 */
export function PortariaPage() {
  const s = useSessao();
  const tem = useTemPermissao();
  const [eventoId, setEventoId] = useState<number | null>(() => Number(localStorage.getItem(CHAVE_EVENTO)) || null);
  if (!s) return <Navigate to="/login" replace />;
  if (s.usuario.trocarSenha) return <Navigate to="/trocar-senha" replace />;
  if (!tem('ticket.validar')) return <p className="p-6 text-suave">Você não tem permissão para acessar a portaria.</p>;

  const escolher = (id: number | null) => {
    if (id) localStorage.setItem(CHAVE_EVENTO, String(id));
    else localStorage.removeItem(CHAVE_EVENTO);
    setEventoId(id);
  };

  return (
    <div className="min-h-screen bg-fundo">
      <header className="flex items-center justify-between gap-3 border-b bg-superficie px-4 py-2 text-sm">
        <div className="flex items-center gap-3">
          <Logo className="h-5" />
          <span className="font-medium">Portaria</span>
        </div>
        <div className="flex items-center gap-3">
          <SeletorTema />
          <span className="hidden text-suave sm:inline">{s.usuario.nome}</span>
          <Link to="/" className="text-suave hover:underline">Sair da portaria</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        {eventoId ? <Leitura eventoId={eventoId} trocar={() => escolher(null)} /> : <EscolherEvento aoEscolher={escolher} />}
      </main>
    </div>
  );
}

function EscolherEvento({ aoEscolher }: { aoEscolher: (id: number) => void }) {
  const [passados, setPassados] = useState(false);
  const q = useQuery({ queryKey: ['portaria-eventos', passados], queryFn: () => api<EventoPortaria[]>(`/portaria/eventos${passados ? '?passados=1' : ''}`) });
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold">Escolha o evento</h1>
      <MensagemErro erro={q.error} />
      <div className="flex flex-col gap-2">
        {q.data?.map((ev) => (
          <button key={ev.id} onClick={() => aoEscolher(ev.id)} className="rounded border bg-superficie p-4 text-left hover:bg-realce">
            <p className="font-medium">{ev.nome}</p>
            <p className="text-sm text-suave">
              {dataHora(ev.dataShow)} · {ev.local.nome} · {ev.local.cidade}/{ev.local.uf}
              {ev.aberturaCasa && ` · abertura ${new Date(ev.aberturaCasa).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          </button>
        ))}
        {q.data?.length === 0 && <p className="text-suave">Nenhum evento para validar.</p>}
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-suave">
        <input type="checkbox" checked={passados} onChange={(e) => setPassados(e.target.checked)} /> Mostrar eventos que já passaram
      </label>
    </div>
  );
}

type Item = RespostaLeitura & { quando: string; offline: boolean };

/** Som curto: agudo para liberado, grave para recusado (ajuda quando a fila anda rápido). */
function bipe(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = ok ? 1200 : 220;
    o.type = ok ? 'sine' : 'square';
    g.gain.value = 0.15;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.12 : 0.35));
    o.onended = () => void ctx.close();
  } catch {
    // sem áudio: segue só com a cor
  }
}

function Leitura({ eventoId, trocar }: { eventoId: number; trocar: () => void }) {
  const qc = useQueryClient();
  const campo = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState('');
  const [camera, setCamera] = useState(false);
  const [atual, setAtual] = useState<Item | null>(null);
  const [historico, setHistorico] = useState<Item[]>([]);
  const [pendentes, setPendentes] = useState(() => filaOffline(eventoId).length);
  const [lista, setLista] = useState<ListaOffline | null>(() => listaOffline(eventoId));
  const [aviso, setAviso] = useState('');
  const [semRede, setSemRede] = useState(false);
  const ocupado = useRef(false);

  const eventos = useQuery({ queryKey: ['portaria-eventos', false], queryFn: () => api<EventoPortaria[]>('/portaria/eventos') });
  const evento = eventos.data?.find((e) => e.id === eventoId);
  const resumo = useQuery({
    queryKey: ['portaria-resumo', eventoId],
    refetchInterval: 15_000,
    retry: false,
    queryFn: () => api<ResumoPortaria>(`/portaria/${eventoId}/resumo`),
  });

  const mostrar = (r: RespostaLeitura, offline: boolean) => {
    const item = { ...r, quando: new Date().toISOString(), offline };
    setAtual(item);
    setHistorico((h) => [item, ...h].slice(0, 12));
    bipe(r.resultado === 'LIBERADO');
  };

  const sincronizar = useCallback(async () => {
    const fila = filaOffline(eventoId);
    if (!fila.length) return;
    try {
      const r = await enviar<{ liberados: number; recusados: number }>(`/portaria/${eventoId}/sincronizar`, 'POST', { leituras: fila });
      // Só remove o que foi enviado (pode ter entrado leitura nova enquanto sincronizava).
      salvarFila(eventoId, filaOffline(eventoId).slice(fila.length));
      setPendentes(filaOffline(eventoId).length);
      setSemRede(false);
      setAviso(`Sincronizado: ${fila.length} leitura(s) enviada(s) · ${r.liberados} entrada(s) confirmada(s)${r.recusados ? ` · ${r.recusados} recusada(s) no servidor` : ''}.`);
      void qc.invalidateQueries({ queryKey: ['portaria-resumo', eventoId] });
    } catch {
      setSemRede(true);
    }
  }, [eventoId, qc]);

  useEffect(() => {
    const online = () => void sincronizar();
    window.addEventListener('online', online);
    const t = setInterval(() => filaOffline(eventoId).length && void sincronizar(), 30_000);
    return () => {
      window.removeEventListener('online', online);
      clearInterval(t);
    };
  }, [eventoId, sincronizar]);

  const ler = async (conteudo: string) => {
    const c = conteudo.trim();
    if (!c || ocupado.current) return;
    ocupado.current = true;
    setTexto('');
    try {
      // Com leituras pendentes, continua offline até sincronizar (a ordem das entradas importa).
      if (filaOffline(eventoId).length && listaOffline(eventoId)) throw new TypeError('fila pendente');
      const r = await enviar<RespostaLeitura>(`/portaria/${eventoId}/ler`, 'POST', { conteudo: c });
      setSemRede(false);
      mostrar(r, false);
      void qc.invalidateQueries({ queryKey: ['portaria-resumo', eventoId] });
    } catch (e) {
      // Servidor fora do ar chega como erro de rede ou 5xx do proxy.
      const deRede = !(e instanceof ErroApi) || e.status >= 500;
      if (!deRede) {
        setAviso((e as Error).message);
      } else {
        setSemRede(true);
        const r = lerOffline(eventoId, c);
        if (r) {
          mostrar(r, true);
          setPendentes(filaOffline(eventoId).length);
          setLista(listaOffline(eventoId));
        } else {
          setAviso('Sem conexão com o servidor e sem lista baixada: não dá para validar. Baixe a lista quando houver internet.');
          bipe(false);
        }
      }
    } finally {
      ocupado.current = false;
      campo.current?.focus();
    }
  };

  const baixarLista = async () => {
    try {
      const l = await api<ListaOffline>(`/portaria/${eventoId}/offline`);
      salvarLista(l);
      setLista(l);
      setAviso(`Lista baixada: ${l.ingressos.length} ingresso(s). Sem internet, a portaria valida por ela.`);
    } catch (e) {
      setAviso(`Não consegui baixar a lista: ${(e as Error).message}`);
    }
  };

  const r = resumo.data;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">{evento?.nome ?? `Evento ${eventoId}`}</h1>
          {evento && <p className="text-sm text-suave">{dataHora(evento.dataShow)} · {evento.local.nome}</p>}
        </div>
        <button onClick={trocar} className="text-sm text-suave hover:underline">Trocar evento</button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded border bg-superficie p-3">
          <p className="text-xs tracking-wide text-suave uppercase">Entradas</p>
          <p className="text-3xl font-semibold" aria-label="Entradas">
            {r ? r.entradas : '-'}
            <span className="text-base font-normal text-suave"> de {r ? r.total : '-'}</span>
          </p>
        </div>
        <div className="rounded border bg-superficie p-3 text-sm">
          <p className="text-xs tracking-wide text-suave uppercase">Conexão</p>
          <p className={`font-medium ${semRede ? 'text-aviso' : 'text-sucesso'}`}>{semRede ? 'Sem internet: validando pela lista' : 'Online'}</p>
          <p className="text-suave">
            {lista ? `Lista: ${lista.ingressos.length} ingressos (${dataHora(lista.geradoEm)})` : 'Lista offline não baixada'}
            {pendentes > 0 && <span className="text-aviso"> · {pendentes} leitura(s) a sincronizar</span>}
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ler(texto);
        }}
        className="flex gap-2"
      >
        <input
          ref={campo}
          autoFocus
          autoComplete="off"
          aria-label="Código do ingresso"
          className="flex-1 rounded border bg-superficie px-4 py-3 font-mono text-lg"
          placeholder="QR ou código"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <Botao className="px-6 text-base">Validar</Botao>
      </form>
      <div className="flex flex-wrap gap-2">
        <Botao type="button" variante="secundario" onClick={() => setCamera(!camera)}>{camera ? 'Fechar câmera' : 'Ler com a câmera'}</Botao>
        <Botao type="button" variante="secundario" onClick={() => void baixarLista()}>{lista ? 'Atualizar lista offline' : 'Baixar lista offline'}</Botao>
        {pendentes > 0 && <Botao type="button" variante="secundario" onClick={() => void sincronizar()}>Sincronizar agora</Botao>}
      </div>
      {camera && <LeitorCamera aoLer={(c) => void ler(c)} />}
      {aviso && (
        <p className="rounded border bg-superficie px-3 py-2 text-sm" role="status">
          {aviso} <button className="ml-2 text-suave hover:underline" onClick={() => setAviso('')}>ok</button>
        </p>
      )}

      {atual && <Resultado item={atual} />}

      {historico.length > 1 && (
        <div>
          <h2 className="mb-2 text-sm font-medium text-suave">Últimas leituras neste aparelho</h2>
          <ul className="divide-y rounded border bg-superficie text-sm">
            {historico.slice(1).map((h, i) => (
              <li key={i} className="flex justify-between gap-2 px-3 py-2">
                <span className="font-mono">{h.ingresso?.codigo ?? '—'}</span>
                <span className="truncate text-suave">{h.ingresso ? `${h.ingresso.area.nome} · ${h.ingresso.modalidade}` : ''}</span>
                <span className={h.resultado === 'LIBERADO' ? 'text-sucesso' : 'text-perigo'}>{h.mensagem}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {r && r.areas.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-medium text-suave">Por área</h2>
          <ul className="divide-y rounded border bg-superficie text-sm">
            {r.areas.map((a) => (
              <li key={a.area} className="flex justify-between px-3 py-2">
                <span>{a.area}</span>
                <span>{a.entradas} de {a.total}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Resultado({ item }: { item: Item }) {
  const ok = item.resultado === 'LIBERADO';
  const x = item.ingresso;
  return (
    <div
      role="alert"
      className={`rounded border-2 p-5 ${ok ? 'border-sucesso bg-sucesso-fundo' : 'border-perigo bg-perigo-fundo'}`}
    >
      <p className={`text-3xl font-bold tracking-tight ${ok ? 'text-sucesso' : 'text-perigo'}`}>{ok ? 'ENTRADA LIBERADA' : item.mensagem.toUpperCase()}</p>
      {item.offline && <p className="mt-1 text-sm text-aviso">Validado sem internet (vai para o servidor na sincronização)</p>}
      {x && (
        <div className="mt-3 text-lg">
          <p className="font-semibold">
            {x.area.nome} · {x.modalidade}
          </p>
          {x.meia && ok && <p className="mt-1 rounded bg-aviso-fundo px-2 py-1 text-base font-medium text-aviso">Confira o documento de meia-entrada / gratuidade</p>}
          {x.titular && <p>Titular: <strong>{x.titular}</strong></p>}
          {x.tipo !== 'VENDA' && <p className="text-base text-suave">{TipoIngressoRotulo[x.tipo as TipoIngresso]}</p>}
          <p className="font-mono text-base text-suave">{x.codigo}</p>
        </div>
      )}
      {item.resultado === 'JA_UTILIZADO' && (item.validadoEm || item.validadoPor) && (
        <p className="mt-2 text-base">Entrou em {dataHora(item.validadoEm)}{item.validadoPor ? ` · lido por ${item.validadoPor}` : ''}</p>
      )}
      {item.resultado === 'OUTRO_EVENTO' && item.outroEvento && <p className="mt-2 text-base">Este ingresso é de: <strong>{item.outroEvento.nome}</strong></p>}
    </div>
  );
}
