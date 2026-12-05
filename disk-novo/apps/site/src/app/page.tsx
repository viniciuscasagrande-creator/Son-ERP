import Link from 'next/link';
import { apiServidor } from '@/lib/api';
import { dataEvento, formatarDinheiro } from '@/lib/formato';
import type { Vitrine } from '@/lib/tipos';

export const dynamic = 'force-dynamic';

export default async function Inicio({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const f = await searchParams;
  const q = new URLSearchParams(Object.entries(f).filter((e): e is [string, string] => !!e[1]));
  const v = (await apiServidor<Vitrine>(`/loja/eventos?${q}`, 0)) ?? { itens: [], cidades: [], generos: [] };

  return (
    <div>
      <form className="flex flex-wrap items-end gap-2 rounded border bg-superficie p-3" action="/">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">
          <span className="text-suave">Buscar evento</span>
          <input name="busca" defaultValue={f.busca} className="rounded border px-3 py-2" placeholder="Show, peça, artista..." />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-suave">Cidade</span>
          <select name="cidade" defaultValue={f.cidade ?? ''} className="rounded border px-3 py-2">
            <option value="">Todas</option>
            {v.cidades.map((c) => <option key={c.cidade} value={c.cidade}>{c.cidade}/{c.uf}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-suave">Gênero</span>
          <select name="generoId" defaultValue={f.generoId ?? ''} className="rounded border px-3 py-2">
            <option value="">Todos</option>
            {v.generos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </select>
        </label>
        <button className="rounded bg-primario px-4 py-2 text-sm font-medium text-primario-texto hover:bg-primario-hover">Buscar</button>
      </form>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {v.itens.map((e) => (
          <Link key={e.id} href={`/evento/${e.slug}`} className="group overflow-hidden rounded border bg-superficie hover:border-texto">
            <div className="aspect-[16/9] bg-realce">
              {e.imagem && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.imagem.url} alt="" className="h-full w-full object-cover" loading="lazy" />
              )}
            </div>
            <div className="p-3">
              <p className="text-xs font-medium text-suave uppercase">{dataEvento(e.dataShow)}</p>
              <h2 className="mt-1 font-semibold group-hover:underline">{e.nome}</h2>
              <p className="text-sm text-suave">{e.local.nome} · {e.local.cidade}/{e.local.uf}</p>
              <p className="mt-2 text-sm">
                {e.status === 'ESGOTADO' ? (
                  <span className="font-medium text-perigo">Esgotado</span>
                ) : e.aPartirDe != null ? (
                  <>A partir de <strong>{formatarDinheiro(e.aPartirDe)}</strong></>
                ) : null}
              </p>
            </div>
          </Link>
        ))}
      </div>
      {v.itens.length === 0 && <p className="mt-10 text-center text-suave">Nenhum evento encontrado.</p>}
    </div>
  );
}
