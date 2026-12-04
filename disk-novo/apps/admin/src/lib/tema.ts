import { useEffect } from 'react';
import { TemaUsuario } from '@disk/shared';
import { enviar } from './api';
import { sessao, useSessao, type Sessao } from './sessao';

// O tema é preferência de cada usuário e fica salvo no cadastro dele (vale em qualquer computador).
// Uma cópia local evita a tela piscar no tema errado antes do login (ver o script em index.html).
const CHAVE = 'disk.tema';
const escuroNoSistema = window.matchMedia('(prefers-color-scheme: dark)');

function aplicar(tema: TemaUsuario) {
  const escuro = tema === 'ESCURO' || (tema === 'SISTEMA' && escuroNoSistema.matches);
  document.documentElement.classList.toggle('dark', escuro);
  localStorage.setItem(CHAVE, tema);
}

const temaLocal = (): TemaUsuario => {
  const t = localStorage.getItem(CHAVE);
  return t && t in TemaUsuario ? (t as TemaUsuario) : 'SISTEMA';
};

/** Mantém o <html> no tema do usuário logado (ou o último usado neste aparelho, antes do login). */
export function useAplicarTema() {
  const s = useSessao();
  const tema = s?.usuario.tema ?? temaLocal();
  useEffect(() => {
    aplicar(tema);
    if (tema !== 'SISTEMA') return;
    // "Sistema": acompanha a troca de tema do computador/celular sem recarregar.
    const ouvir = () => aplicar(tema);
    escuroNoSistema.addEventListener('change', ouvir);
    return () => escuroNoSistema.removeEventListener('change', ouvir);
  }, [tema]);
  return tema;
}

/** Troca o tema na hora e grava no cadastro do usuário. */
export async function escolherTema(tema: TemaUsuario) {
  const atual = sessao.obter();
  if (!atual) return aplicar(tema);
  const anterior = atual.usuario.tema;
  sessao.definir({ ...atual, usuario: { ...atual.usuario, tema } });
  try {
    const usuario = await enviar<Sessao['usuario']>('/auth/preferencias', 'PATCH', { tema });
    const s = sessao.obter();
    if (s) sessao.definir({ ...s, usuario: { ...s.usuario, ...usuario } });
  } catch {
    const s = sessao.obter();
    if (s) sessao.definir({ ...s, usuario: { ...s.usuario, tema: anterior } });
  }
}
