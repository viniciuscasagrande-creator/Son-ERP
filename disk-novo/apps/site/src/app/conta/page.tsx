'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, useSessao } from '@/lib/cliente';
import { dataEvento, formatarDinheiro } from '@/lib/formato';
import { rotuloStatus } from '@/components/StatusPedido';
import type { PedidoSite } from '@/lib/tipos';

type Resumo = Pick<PedidoSite, 'codigo' | 'status' | 'total' | 'quantidade' | 'criadoEm'> & { evento: { nome: string; slug: string; dataShow: string; local: { nome: string; cidade: string; uf: string } } };

export default function ContaPage() {
  const sessao = useSessao();
  const [pedidos, setPedidos] = useState<Resumo[] | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (sessao) api<Resumo[]>('/loja/conta/pedidos').then(setPedidos).catch((e: Error) => setErro(e.message));
  }, [sessao?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sessao) return <p className="text-center">Entre para ver seus ingressos. <Link href="/entrar?voltar=/conta" className="underline">Entrar</Link></p>;
  return (
    <div>
      <h1 className="text-2xl font-semibold">Meus ingressos</h1>
      <p className="text-sm text-suave">{sessao.cliente.nome} · {sessao.cliente.email}</p>
      {erro && <p className="mt-4 text-perigo">{erro}</p>}
      <ul className="mt-4 flex flex-col gap-3">
        {pedidos?.map((p) => (
          <li key={p.codigo}>
            <Link href={`/conta/pedidos/${p.codigo}`} className="flex flex-wrap items-center gap-3 rounded border bg-superficie p-4 hover:border-texto">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.evento.nome}</p>
                <p className="text-sm text-suave">{dataEvento(p.evento.dataShow)} · {p.evento.local.nome}</p>
                <p className="text-xs text-suave">Pedido {p.codigo} · {p.quantidade} ingresso(s) · {formatarDinheiro(p.total)}</p>
              </div>
              {rotuloStatus(p.status)}
            </Link>
          </li>
        ))}
      </ul>
      {pedidos?.length === 0 && <p className="mt-6 text-suave">Você ainda não tem pedidos. <Link href="/" className="underline">Ver eventos</Link></p>}
    </div>
  );
}
