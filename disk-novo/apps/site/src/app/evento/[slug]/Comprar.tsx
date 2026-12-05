'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatarDinheiro } from '@/lib/formato';
import { salvarCarrinho, useCarrinho } from '@/lib/cliente';
import type { EventoPagina } from '@/lib/tipos';

/** Escolha dos ingressos: quantidade por área e modalidade, total e ir para o pagamento. */
export function Comprar({ evento: e }: { evento: EventoPagina }) {
  const router = useRouter();
  const atual = useCarrinho();
  const doEvento = atual?.eventoId === e.id ? atual : null;
  const [qtd, setQtd] = useState<Record<string, number>>(() =>
    Object.fromEntries((doEvento?.itens ?? []).map((i) => [`${i.areaId}-${i.modalidadeId}`, i.quantidade])),
  );
  const chave = (l: { areaId: number; modalidadeId: number }) => `${l.areaId}-${l.modalidadeId}`;
  const total = e.linhas.reduce((s, l) => s + (qtd[chave(l)] ?? 0) * l.total, 0);
  const quantidade = Object.values(qtd).reduce((s, n) => s + n, 0);
  const limite = e.maxPorPedido ?? 20;
  const mudar = (k: string, d: number) => setQtd((q) => ({ ...q, [k]: Math.max(0, (q[k] ?? 0) + d) }));

  if (!e.vendas.abertas) {
    return <div className="rounded border bg-superficie p-4 text-center font-medium">{e.vendas.mensagem}</div>;
  }
  const comprar = () => {
    salvarCarrinho({
      eventoId: e.id,
      slug: e.slug,
      evento: e.nome,
      dataShow: e.dataShow,
      local: `${e.local.nome} · ${e.local.cidade}/${e.local.uf}`,
      maxPorPedido: e.maxPorPedido,
      itens: e.linhas
        .filter((l) => qtd[chave(l)])
        .map((l) => ({ areaId: l.areaId, modalidadeId: l.modalidadeId, area: l.area, modalidade: l.modalidade, nominal: l.nominal, total: l.total, quantidade: qtd[chave(l)] })),
    });
    router.push('/checkout');
  };

  return (
    <div className="rounded border bg-superficie">
      <h2 className="border-b px-4 py-3 font-semibold">Ingressos</h2>
      <ul>
        {e.linhas.map((l) => {
          const k = chave(l);
          const esgotado = l.disponibilidade === 'ESGOTADO';
          return (
            <li key={k} className="flex items-center gap-3 border-b px-4 py-3 last:border-b-0">
              {l.cor && <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: l.cor }} aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{l.area}</p>
                <p className="text-sm text-suave">
                  {l.modalidade} · {formatarDinheiro(l.total)}
                  {l.taxa > 0 && <span className="text-xs"> (inclui {formatarDinheiro(l.taxa)} de taxa)</span>}
                </p>
                {l.tipoModalidade === 'MEIA' && <p className="text-xs text-suave">Apresente o documento da meia-entrada na portaria.</p>}
                {l.disponibilidade === 'ULTIMOS' && <p className="text-xs font-medium text-aviso">Últimos ingressos</p>}
              </div>
              {esgotado ? (
                <span className="text-sm font-medium text-perigo">Esgotado</span>
              ) : (
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={`Menos ${l.area} ${l.modalidade}`} disabled={!qtd[k]} onClick={() => mudar(k, -1)} className="h-8 w-8 rounded border disabled:opacity-40">−</button>
                  <span className="w-5 text-center tabular-nums">{qtd[k] ?? 0}</span>
                  <button type="button" aria-label={`Mais ${l.area} ${l.modalidade}`} disabled={quantidade >= limite} onClick={() => mudar(k, 1)} className="h-8 w-8 rounded border disabled:opacity-40">+</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="border-t px-4 py-3">
        <p className="flex justify-between text-lg">
          <span>{quantidade} ingresso(s)</span>
          <strong>{formatarDinheiro(total)}</strong>
        </p>
        {e.maxPorPedido && <p className="text-xs text-suave">Máximo de {e.maxPorPedido} por pedido.</p>}
        <button
          type="button"
          disabled={!quantidade}
          onClick={comprar}
          className="mt-3 w-full rounded bg-primario px-4 py-3 font-medium text-primario-texto hover:bg-primario-hover disabled:opacity-40"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}
