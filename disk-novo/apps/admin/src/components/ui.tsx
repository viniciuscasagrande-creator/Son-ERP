import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Botao({
  variante = 'primario',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'perigo' }) {
  const estilos = {
    primario: 'bg-slate-900 text-white hover:bg-slate-700',
    secundario: 'border bg-white hover:bg-slate-100',
    perigo: 'bg-red-600 text-white hover:bg-red-500',
  }[variante];
  return (
    <button
      className={`rounded px-4 py-2 text-sm disabled:opacity-50 ${estilos} ${className}`}
      {...props}
    />
  );
}

export function Campo({
  label,
  erro,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; erro?: string }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input className="rounded border px-2 py-1.5 disabled:bg-slate-100" {...props} />
      {erro && <span className="text-xs text-red-600">{erro}</span>}
    </label>
  );
}

export function Selecao({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <select className="rounded border bg-white px-2 py-1.5" {...props}>
        {children}
      </select>
    </label>
  );
}

export function Modal({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div className="w-full max-w-lg rounded bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          <button onClick={aoFechar} className="text-slate-500 hover:text-slate-900" aria-label="Fechar">
            ✕
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function MensagemErro({ erro }: { erro: unknown }) {
  if (!erro) return null;
  return (
    <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {erro instanceof Error ? erro.message : String(erro)}
    </p>
  );
}

export const dataHora = (v?: string | null) =>
  v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '-';
