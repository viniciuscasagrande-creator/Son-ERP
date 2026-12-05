'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, salvarCarrinho, useCarrinho, useSessao } from '@/lib/cliente';
import { dataLonga, formatarDinheiro } from '@/lib/formato';
import type { EventoPagina, PedidoSite } from '@/lib/tipos';

const campo = 'rounded border px-3 py-2';

export default function CheckoutPage() {
  const router = useRouter();
  const sessao = useSessao();
  const carrinho = useCarrinho();
  const [evento, setEvento] = useState<EventoPagina | null>(null);
  const [titulares, setTitulares] = useState<Record<string, { nome: string; cpf: string }[]>>({});
  const [modoEntregaId, setModo] = useState<number>();
  const [formaId, setForma] = useState<number>();
  const [cartao, setCartao] = useState({ numero: '', nome: '', validade: '', cvv: '', parcelas: 1 });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);

  useEffect(() => {
    if (!carrinho) return;
    fetch(`/api/loja/eventos/${carrinho.slug}`).then((r) => (r.ok ? r.json() : null)).then((e: EventoPagina | null) => {
      setEvento(e);
      if (e) {
        setModo((m) => m ?? e.modosEntrega[0]?.id);
        setForma((f) => f ?? e.formasPagamento.find((x) => x.tipo === 'PIX')?.id ?? e.formasPagamento[0]?.id);
      }
    });
  }, [carrinho?.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!montado) return null;
  if (!carrinho) {
    return <p className="text-center text-suave">Seu carrinho está vazio. <Link href="/" className="underline">Ver eventos</Link></p>;
  }
  if (!sessao) {
    return (
      <div className="mx-auto max-w-md rounded border bg-superficie p-6 text-center">
        <p>Para finalizar a compra, entre na sua conta ou crie uma.</p>
        <Link href="/entrar?voltar=/checkout" className="mt-4 inline-block rounded bg-primario px-4 py-2 font-medium text-primario-texto">Entrar ou criar conta</Link>
      </div>
    );
  }

  const total = carrinho.itens.reduce((s, i) => s + i.total * i.quantidade, 0);
  const forma = evento?.formasPagamento.find((f) => f.id === formaId);
  const chave = (i: { areaId: number; modalidadeId: number }) => `${i.areaId}-${i.modalidadeId}`;
  const titular = (k: string, n: number, campoT: 'nome' | 'cpf', valor: string) =>
    setTitulares((t) => {
      const lista = [...(t[k] ?? [])];
      lista[n] = { ...(lista[n] ?? { nome: '', cpf: '' }), [campoT]: valor };
      return { ...t, [k]: lista };
    });

  const finalizar = async () => {
    setErro('');
    setEnviando(true);
    try {
      // Ambiente de desenvolvimento (gateway simulado): o "token" do cartão é montado aqui.
      // Com o gateway real, o script dele gera o token no navegador e o número nunca sai daqui.
      const cartaoToken = forma?.tipo === 'CREDITO' ? `tok_${cartao.numero.replace(/\D/g, '').slice(-4)}` : undefined;
      const p = await api<PedidoSite>('/loja/checkout', {
        metodo: 'POST',
        corpo: {
          eventoId: carrinho.eventoId,
          modoEntregaId,
          formaPagamentoId: formaId,
          parcelas: forma?.tipo === 'CREDITO' ? cartao.parcelas : undefined,
          cartaoToken,
          itens: carrinho.itens.map((i) => ({
            areaId: i.areaId,
            modalidadeId: i.modalidadeId,
            quantidade: i.quantidade,
            titulares: i.nominal ? (titulares[chave(i)] ?? []).map((t) => ({ nome: t.nome, cpf: t.cpf || undefined })) : undefined,
          })),
        },
      });
      salvarCarrinho(null);
      router.push(`/conta/pedidos/${p.codigo}`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="flex flex-col gap-6">
        <section className="rounded border bg-superficie p-4">
          <h1 className="text-xl font-semibold">{carrinho.evento}</h1>
          <p className="text-sm text-suave">{dataLonga(carrinho.dataShow)} · {carrinho.local}</p>
          <ul className="mt-3 divide-y">
            {carrinho.itens.map((i) => (
              <li key={chave(i)} className="py-2">
                <p className="flex justify-between">
                  <span>{i.quantidade}× {i.area} · {i.modalidade}</span>
                  <span>{formatarDinheiro(i.total * i.quantidade)}</span>
                </p>
                {i.nominal && (
                  <div className="mt-2 flex flex-col gap-2">
                    <p className="text-xs text-suave">Ingresso nominal: informe o nome de quem vai usar cada um.</p>
                    {Array.from({ length: i.quantidade }, (_, n) => (
                      <div key={n} className="grid gap-2 sm:grid-cols-[1fr_180px]">
                        <input className={campo} placeholder={`Nome do titular ${n + 1}`} value={titulares[chave(i)]?.[n]?.nome ?? ''} onChange={(ev) => titular(chave(i), n, 'nome', ev.target.value)} />
                        <input className={campo} placeholder="CPF (opcional)" inputMode="numeric" value={titulares[chave(i)]?.[n]?.cpf ?? ''} onChange={(ev) => titular(chave(i), n, 'cpf', ev.target.value)} />
                      </div>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Link href={`/evento/${carrinho.slug}`} className="mt-2 inline-block text-sm text-suave underline">Alterar ingressos</Link>
        </section>

        <section className="rounded border bg-superficie p-4">
          <h2 className="font-semibold">Como receber</h2>
          <div className="mt-2 flex flex-col gap-2">
            {evento?.modosEntrega.map((m) => (
              <label key={m.id} className="flex items-start gap-2 text-sm">
                <input type="radio" name="entrega" checked={modoEntregaId === m.id} onChange={() => setModo(m.id)} className="mt-1" />
                <span><span className="font-medium">{m.nome}</span>{m.instrucoes && <span className="block text-suave">{m.instrucoes}</span>}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded border bg-superficie p-4">
          <h2 className="font-semibold">Pagamento</h2>
          <div className="mt-2 flex gap-4">
            {evento?.formasPagamento.map((f) => (
              <label key={f.id} className="flex items-center gap-2 text-sm">
                <input type="radio" name="forma" checked={formaId === f.id} onChange={() => setForma(f.id)} /> {f.nome}
              </label>
            ))}
          </div>
          {forma?.tipo === 'PIX' && <p className="mt-2 text-sm text-suave">Depois de confirmar, mostramos o QR do PIX. Os ingressos ficam reservados por 15 minutos.</p>}
          {forma?.tipo === 'CREDITO' && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <input className={`${campo} sm:col-span-2`} placeholder="Número do cartão" inputMode="numeric" autoComplete="cc-number" value={cartao.numero} onChange={(ev) => setCartao({ ...cartao, numero: ev.target.value })} />
              <input className={`${campo} sm:col-span-2`} placeholder="Nome impresso no cartão" autoComplete="cc-name" value={cartao.nome} onChange={(ev) => setCartao({ ...cartao, nome: ev.target.value })} />
              <input className={campo} placeholder="Validade (MM/AA)" autoComplete="cc-exp" value={cartao.validade} onChange={(ev) => setCartao({ ...cartao, validade: ev.target.value })} />
              <input className={campo} placeholder="CVV" inputMode="numeric" autoComplete="cc-csc" value={cartao.cvv} onChange={(ev) => setCartao({ ...cartao, cvv: ev.target.value })} />
              <select className={`${campo} sm:col-span-2`} value={cartao.parcelas} onChange={(ev) => setCartao({ ...cartao, parcelas: Number(ev.target.value) })}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}x de {formatarDinheiro(Math.ceil(total / n))}</option>)}
              </select>
              <p className="text-xs text-suave sm:col-span-2">Ambiente de testes: nenhum cartão é cobrado.</p>
            </div>
          )}
        </section>
      </div>

      <aside className="h-fit rounded border bg-superficie p-4 lg:sticky lg:top-4">
        <p className="flex justify-between text-lg"><span>Total</span><strong>{formatarDinheiro(total)}</strong></p>
        <p className="text-xs text-suave">Taxa de conveniência já incluída nos valores.</p>
        {erro && <p className="mt-3 rounded bg-perigo-fundo px-3 py-2 text-sm text-perigo">{erro}</p>}
        <button
          type="button"
          onClick={finalizar}
          disabled={enviando || !modoEntregaId || !formaId}
          className="mt-3 w-full rounded bg-primario px-4 py-3 font-medium text-primario-texto hover:bg-primario-hover disabled:opacity-40"
        >
          {enviando ? 'Processando...' : forma?.tipo === 'CREDITO' ? 'Pagar com cartão' : 'Gerar PIX'}
        </button>
        <button type="button" onClick={() => salvarCarrinho(null)} className="mt-2 w-full text-sm text-suave">Esvaziar carrinho</button>
      </aside>
    </div>
  );
}
