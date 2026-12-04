import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { sessao, useSessao, type Sessao } from '../../lib/sessao';
import { Botao, Campo, MensagemErro } from '../../components/ui';
import { Logo } from '../../components/Logo';

export function LoginPage() {
  const atual = useSessao();
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');

  const entrar = useMutation({
    mutationFn: () =>
      api<Sessao>('/auth/login', { method: 'POST', body: JSON.stringify({ login, senha }) }),
    onSuccess: (s) => sessao.definir(s),
  });

  if (atual) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-fundo p-4">
      <form
        className="flex w-full max-w-sm flex-col gap-4 rounded border bg-superficie p-6 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          entrar.mutate();
        }}
      >
        <div className="flex flex-col items-center gap-2 pb-2">
          <Logo className="h-9" />
          <p className="text-sm text-suave">Acesso ao sistema</p>
        </div>
        <Campo label="Login" value={login} onChange={(e) => setLogin(e.target.value.trim())} autoFocus autoComplete="username" />
        <Campo label="Senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" />
        <MensagemErro erro={entrar.error} />
        <Botao disabled={!login || !senha || entrar.isPending}>
          {entrar.isPending ? 'Entrando...' : 'Entrar'}
        </Botao>
      </form>
    </div>
  );
}
