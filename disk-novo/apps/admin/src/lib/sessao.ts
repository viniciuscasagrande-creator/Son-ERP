import { useSyncExternalStore } from 'react';
import type { UsuarioSessao } from '@disk/shared';

export interface Sessao {
  accessToken: string;
  refreshToken: string;
  usuario: UsuarioSessao & { trocarSenha: boolean };
}

const CHAVE = 'disk.sessao';
const ouvintes = new Set<() => void>();

function ler(): Sessao | null {
  try {
    const bruto = localStorage.getItem(CHAVE);
    return bruto ? (JSON.parse(bruto) as Sessao) : null;
  } catch {
    return null;
  }
}

let atual: Sessao | null = ler();

// Logout em uma aba vale para as outras abas abertas.
window.addEventListener('storage', (e) => {
  if (e.key === CHAVE) {
    atual = ler();
    ouvintes.forEach((f) => f());
  }
});

export const sessao = {
  obter: () => atual,
  definir(nova: Sessao | null) {
    atual = nova;
    if (nova) localStorage.setItem(CHAVE, JSON.stringify(nova));
    else localStorage.removeItem(CHAVE);
    ouvintes.forEach((f) => f());
  },
  sair() {
    sessao.definir(null);
  },
};

function assinar(f: () => void) {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function useSessao() {
  return useSyncExternalStore(assinar, sessao.obter);
}

export function useTemPermissao() {
  const s = useSessao();
  /** Uma permissão, ou uma lista (basta ter uma delas). */
  return (permissao?: string | readonly string[]) => {
    if (!permissao || (Array.isArray(permissao) && !permissao.length)) return true;
    const lista: readonly string[] = typeof permissao === 'string' ? [permissao] : permissao;
    return lista.some((x) => !!s?.usuario.permissoes.includes(x));
  };
}
