'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, baixar, useSessao } from '@/lib/cliente';
import { dataLonga, formatarDinheiro } from '@/lib/formato';
import { rotuloStatus } from '@/components/StatusPedido';
import type { PedidoSite } from '@/lib/tipos';

function Qr({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    QRCode.toString(texto, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then(setSvg);
  }, [texto]);
  return <div className="qr-ingresso mx-auto w-56" role="img" aria-label={rotulo} dangerouslySetInnerHTML={{ __html: svg }} />;
}

function Contagem({ ate, aoAcabar }: { ate: string; aoAcabar: () => void }) {
  const [resta, setResta] = useState(() => new Date(ate).getTime() - Date.now());
  useEffect(() => {
    const t = setInterval(() => {
      const r = new Date(ate).getTime() - Date.now();
      setResta(r);
      if (r <= 0) {
        clearInterval(t);
        aoAcabar();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [ate, aoAcabar]);
  const s = Math.max(0, Math.floor(resta / 1000));
  return <span className="tabular-nums">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

export default function PedidoPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = use(params);
  const sessao = useSessao();
  const [p, setP] = useState<PedidoSite | null>(null);
  const [erro, setErro] = useState('');
  const [copiado, setCopiado] = useState(false);
  const carregar = useCallback(() => api<PedidoSite>(`/loja/conta/pedidos/${codigo}`).then(setP).catch((e: Error) => setErro(e.message)), [codigo]);

  useEffect(() => {
    if (sessao) void carregar();
  }, [sessao?.token, carregar]); // eslint-disable-line react-hooks/exhaustive-deps
  // Enquanto espera o PIX, confere a cada 4 segundos se o pagamento chegou.
  useEffect(() => {
    if (p?.status !== 'AGUARDANDO_PAGAMENTO') return;
    const t = setInterval(() => void carregar(), 4000);
    return () => clearInterval(t);
  }, [p?.status, carregar]);

  if (!sessao) return <p className="text-center"><Link href={`/entrar?voltar=/conta/pedidos/${codigo}`} className="underline">Entre</Link> para ver este pedido.</p>;
  if (erro) return <p className="text-center text-perigo">{erro}</p>;
  if (!p) return <p className="text-center text-suave">Carregando...</p>;
  const pix = p.pagamento.find((g) => g.pix)?.pix;
  const ingressos = p.itens.flatMap((i) => i.ingressos.map((x) => ({ ...x, area: i.area, modalidade: i.modalidade })));

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/conta" className="text-sm text-suave">‹ Meus ingressos</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{p.evento.nome}</h1>
          <p className="text-suave">{dataLonga(p.evento.dataShow)} · {p.evento.local.nome} · {p.evento.local.cidade}/{p.evento.local.uf}</p>
          <p className="text-sm text-suave">Pedido {p.codigo} · {p.quantidade} ingresso(s) · {formatarDinheiro(p.total)}</p>
        </div>
        {rotuloStatus(p.status)}
      </div>

      {p.status === 'AGUARDANDO_PAGAMENTO' && pix && (
        <section className="mt-6 rounded border bg-superficie p-5 text-center">
          <h2 className="text-lg font-semibold">Pague com PIX</h2>
          <p className="text-sm text-suave">
            Abra o app do seu banco e leia o QR ou use o código copia e cola. Reserva válida por{' '}
            {p.expiraEm && <strong><Contagem ate={p.expiraEm} aoAcabar={() => void carregar()} /></strong>}.
          </p>
          <div className="mt-4"><Qr texto={pix} rotulo="QR do PIX" /></div>
          <div className="mt-4 flex gap-2">
            <input readOnly value={pix} className="min-w-0 flex-1 rounded border px-3 py-2 font-mono text-xs" aria-label="PIX copia e cola" />
            <button type="button" onClick={() => navigator.clipboard.writeText(pix).then(() => setCopiado(true))} className="rounded bg-primario px-3 py-2 text-sm font-medium text-primario-texto">
              {copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <p className="mt-3 text-xs text-suave">Assim que o pagamento for confirmado, os ingressos aparecem aqui e chegam no seu e-mail.</p>
        </section>
      )}

      {p.status !== 'PAGO' && p.status !== 'AGUARDANDO_PAGAMENTO' && (
        <p className="mt-6 rounded border bg-realce px-4 py-3 text-sm">
          {p.motivo ?? 'Este pedido não está ativo.'}{' '}
          <Link href={`/evento/${p.evento.slug}`} className="underline">Comprar de novo</Link>
        </p>
      )}

      {p.status === 'PAGO' && (
        <section className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Seus ingressos</h2>
            <button type="button" onClick={() => baixar(`/loja/conta/pedidos/${p.codigo}/ingressos.pdf`, `ingressos-${p.codigo}.pdf`).catch((e: Error) => setErro(e.message))} className="rounded border px-3 py-2 text-sm font-medium">
              Baixar PDF
            </button>
          </div>
          {p.modoEntrega && <p className="text-sm text-suave">{p.modoEntrega.nome}{p.modoEntrega.instrucoes ? `: ${p.modoEntrega.instrucoes}` : ''}</p>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {ingressos.map((x) => (
              <div key={x.codigo} className="rounded border bg-superficie p-4 text-center">
                <p className="font-semibold">{x.area}</p>
                <p className="text-sm text-suave">{x.modalidade}{x.nomeTitular ? ` · ${x.nomeTitular}` : ''}</p>
                {x.qr ? <div className="mt-3"><Qr texto={x.qr} rotulo={`QR do ingresso ${x.codigo}`} /></div> : <p className="my-6 text-sm text-suave">{x.status === 'UTILIZADO' ? 'Ingresso já utilizado' : 'Ingresso cancelado'}</p>}
                <p className="mt-2 font-mono text-sm tracking-widest">{x.codigo}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-suave">Cada QR vale uma única entrada. Não compartilhe nem publique seus ingressos.</p>
        </section>
      )}
    </div>
  );
}
