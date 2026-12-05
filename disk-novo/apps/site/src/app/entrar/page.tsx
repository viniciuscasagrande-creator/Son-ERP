'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api, salvarSessao, type Sessao } from '@/lib/cliente';

const campo = 'rounded border px-3 py-2';

function Entrar() {
  const router = useRouter();
  const voltar = useSearchParams().get('voltar') ?? '/conta';
  const [modo, setModo] = useState<'entrar' | 'cadastro'>('entrar');
  const [f, setF] = useState({ login: '', senha: '', nome: '', cpf: '', email: '', celular: '', aceitaEmail: false });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const set = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value });

  const enviar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const s =
        modo === 'entrar'
          ? await api<Sessao>('/loja/entrar', { metodo: 'POST', corpo: { login: f.login, senha: f.senha } })
          : await api<Sessao>('/loja/conta', { metodo: 'POST', corpo: { nome: f.nome, cpf: f.cpf, email: f.email, celular: f.celular, senha: f.senha, aceitaEmail: f.aceitaEmail } });
      salvarSessao(s);
      router.replace(voltar);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded border bg-superficie p-6">
      <div className="mb-4 flex gap-4 border-b">
        {(['entrar', 'cadastro'] as const).map((m) => (
          <button key={m} type="button" onClick={() => { setModo(m); setErro(''); }} className={`-mb-px border-b-2 pb-2 ${modo === m ? 'border-texto font-semibold' : 'border-transparent text-suave'}`}>
            {m === 'entrar' ? 'Entrar' : 'Criar conta'}
          </button>
        ))}
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-3">
        {modo === 'entrar' ? (
          <label className="flex flex-col gap-1 text-sm">E-mail ou CPF<input className={campo} value={f.login} onChange={set('login')} autoComplete="username" required /></label>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm">Nome completo<input className={campo} value={f.nome} onChange={set('nome')} autoComplete="name" required /></label>
            <label className="flex flex-col gap-1 text-sm">CPF<input className={campo} value={f.cpf} onChange={set('cpf')} inputMode="numeric" required /></label>
            <label className="flex flex-col gap-1 text-sm">E-mail<input className={campo} type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>
            <label className="flex flex-col gap-1 text-sm">Celular com DDD<input className={campo} value={f.celular} onChange={set('celular')} inputMode="tel" autoComplete="tel" required /></label>
          </>
        )}
        <label className="flex flex-col gap-1 text-sm">
          Senha{modo === 'cadastro' && <span className="text-xs text-suave">mínimo 8 caracteres</span>}
          <input className={campo} type="password" value={f.senha} onChange={set('senha')} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required />
        </label>
        {modo === 'cadastro' && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.aceitaEmail} onChange={set('aceitaEmail')} /> Quero receber novidades por e-mail
          </label>
        )}
        {erro && <p className="rounded bg-perigo-fundo px-3 py-2 text-sm text-perigo">{erro}</p>}
        <button disabled={enviando} className="rounded bg-primario px-4 py-2.5 font-medium text-primario-texto hover:bg-primario-hover disabled:opacity-50">
          {modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
        {modo === 'cadastro' && <p className="text-xs text-suave">Já comprou na bilheteria? Use o mesmo CPF e e-mail para ver seus pedidos aqui.</p>}
      </form>
    </div>
  );
}

export default function EntrarPage() {
  return <Suspense><Entrar /></Suspense>;
}
