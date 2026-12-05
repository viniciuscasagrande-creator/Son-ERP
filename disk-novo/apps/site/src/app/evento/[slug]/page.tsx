import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { apiServidor } from '@/lib/api';
import { classificacao, dataLonga } from '@/lib/formato';
import type { EventoPagina } from '@/lib/tipos';
import { Comprar } from './Comprar';

type Props = { params: Promise<{ slug: string }> };
const carregar = (slug: string) => apiServidor<EventoPagina>(`/loja/eventos/${encodeURIComponent(slug)}`, 15);
const textoPuro = (html: string | null) => (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const e = await carregar((await params).slug);
  if (!e) return { title: 'Evento não encontrado' };
  const descricao = `${dataLonga(e.dataShow)} · ${e.local.nome}, ${e.local.cidade}/${e.local.uf}. ${textoPuro(e.descricao).slice(0, 140)}`;
  const imagem = e.imagens.find((i) => i.principal) ?? e.imagens[0];
  return { title: e.nome, description: descricao, openGraph: { title: e.nome, description: descricao, images: imagem ? [imagem.url] : [] } };
}

export default async function EventoPage({ params }: Props) {
  const e = await carregar((await params).slug);
  if (!e) notFound();
  const capa = e.banners[0] ?? e.imagens.find((i) => i.principal) ?? e.imagens[0];
  const l = e.local;
  const endereco = [l.rua && `${l.rua}${l.numero ? `, ${l.numero}` : ''}`, l.bairro, `${l.cidade}/${l.uf}`].filter(Boolean).join(' · ');

  return (
    <article>
      {capa && (
        <div className="overflow-hidden rounded border bg-realce">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={capa.url} alt="" className="max-h-96 w-full object-cover" />
        </div>
      )}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <h1 className="text-3xl font-bold">{e.nome}</h1>
          <p className="mt-2 font-medium">{dataLonga(e.dataShow)}</p>
          {e.aberturaCasa && (
            <p className="text-sm text-suave">
              Abertura da casa: {new Date(e.aberturaCasa).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
          <p className="mt-2">{l.nome}</p>
          <p className="text-sm text-suave">{endereco}</p>
          <p className="mt-2 text-sm">
            Classificação: <strong>{classificacao(e.classificacaoEtaria)}</strong>
            {e.generos.length > 0 && <span className="text-suave"> · {e.generos.map((g) => g.nome).join(', ')}</span>}
          </p>
          {e.avisoVenda && <p className="mt-4 rounded border bg-aviso-fundo px-3 py-2 text-sm text-aviso">{e.avisoVenda}</p>}
          {e.descricao && <div className="texto-rico mt-6" dangerouslySetInnerHTML={{ __html: e.descricao }} />}
          {e.politicaEntrega && (
            <section className="mt-6">
              <h2 className="font-semibold">Entrega dos ingressos</h2>
              <p className="mt-1 text-sm whitespace-pre-line text-suave">{e.politicaEntrega}</p>
            </section>
          )}
        </div>
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <Comprar evento={e} />
        </aside>
      </div>
    </article>
  );
}
