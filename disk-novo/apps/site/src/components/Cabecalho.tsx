'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { salvarSessao, useCarrinho, useSessao } from '@/lib/cliente';
import { Logo } from './Logo';

type Tema = 'claro' | 'escuro' | 'sistema';
function aplicarTema(t: Tema) {
  const escuro = t === 'escuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', escuro);
}

export function Cabecalho() {
  const sessao = useSessao();
  const carrinho = useCarrinho();
  const [tema, setTema] = useState<Tema>('sistema');
  useEffect(() => setTema((localStorage.getItem('disk.site.tema') as Tema) ?? 'sistema'), []);
  const trocarTema = () => {
    const proximo: Tema = tema === 'sistema' ? 'claro' : tema === 'claro' ? 'escuro' : 'sistema';
    localStorage.setItem('disk.site.tema', proximo);
    setTema(proximo);
    aplicarTema(proximo);
  };
  const qtd = carrinho?.itens.reduce((s, i) => s + i.quantidade, 0) ?? 0;

  return (
    <header className="border-b bg-superficie">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" aria-label="Início"><Logo /></Link>
        <nav className="ml-auto flex items-center gap-4 text-sm">
          <button type="button" onClick={trocarTema} className="text-suave hover:text-texto" title="Tema da tela">
            Tema: {tema === 'sistema' ? 'automático' : tema}
          </button>
          {qtd > 0 && (
            <Link href="/checkout" className="rounded bg-realce px-3 py-1.5 font-medium">
              Carrinho ({qtd})
            </Link>
          )}
          {sessao ? (
            <>
              <Link href="/conta" className="font-medium">Meus ingressos</Link>
              <button type="button" className="text-suave hover:text-texto" onClick={() => salvarSessao(null)}>Sair</button>
            </>
          ) : (
            <Link href="/entrar" className="font-medium">Entrar</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
