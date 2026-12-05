'use client';
import { useSyncExternalStore } from 'react';
import type { Carrinho, ClienteSite } from './tipos';

/** Sessão do cliente e carrinho no navegador (localStorage), com aviso para os componentes. */
const CHAVE_SESSAO = 'disk.site.sessao';
const CHAVE_CARRINHO = 'disk.site.carrinho';
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => {
  ouvintes.add(f);
  window.addEventListener('storage', f);
  return () => {
    ouvintes.delete(f);
    window.removeEventListener('storage', f);
  };
};

export interface Sessao {
  token: string;
  cliente: ClienteSite;
}

const ler = (chave: string) => (typeof window === 'undefined' ? null : localStorage.getItem(chave));

export const useSessao = (): Sessao | null => {
  const bruto = useSyncExternalStore(assinar, () => ler(CHAVE_SESSAO), () => null);
  return bruto ? (JSON.parse(bruto) as Sessao) : null;
};
export function salvarSessao(s: Sessao | null) {
  if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s));
  else localStorage.removeItem(CHAVE_SESSAO);
  avisar();
}

export const useCarrinho = (): Carrinho | null => {
  const bruto = useSyncExternalStore(assinar, () => ler(CHAVE_CARRINHO), () => null);
  return bruto ? (JSON.parse(bruto) as Carrinho) : null;
};
export function salvarCarrinho(c: Carrinho | null) {
  if (c && c.itens.length) localStorage.setItem(CHAVE_CARRINHO, JSON.stringify(c));
  else localStorage.removeItem(CHAVE_CARRINHO);
  avisar();
}

/** Chamadas do navegador para a API (pelo proxy /api do próprio site). */
export async function api<T>(caminho: string, opcoes: { metodo?: string; corpo?: unknown } = {}): Promise<T> {
  const token = ler(CHAVE_SESSAO) ? (JSON.parse(ler(CHAVE_SESSAO)!) as Sessao).token : null;
  const r = await fetch(`/api${caminho}`, {
    method: opcoes.metodo ?? 'GET',
    headers: { ...(opcoes.corpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: opcoes.corpo ? JSON.stringify(opcoes.corpo) : undefined,
  });
  if (r.status === 401 && token) salvarSessao(null);
  const dados = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  if (!r.ok) throw new Error([].concat(dados?.message ?? `Erro ${r.status}`).join('; '));
  return dados as T;
}

export async function baixar(caminho: string, nome: string) {
  const token = (JSON.parse(ler(CHAVE_SESSAO) ?? 'null') as Sessao | null)?.token;
  const r = await fetch(`/api${caminho}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error('Não foi possível baixar o arquivo');
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  a.click();
  URL.revokeObjectURL(url);
}
