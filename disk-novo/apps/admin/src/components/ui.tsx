import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

export function Botao({
  variante = 'primario',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: 'primario' | 'secundario' | 'perigo' }) {
  const estilos = {
    primario: 'bg-primario text-primario-texto hover:bg-primario-hover',
    secundario: 'border bg-superficie hover:bg-realce',
    perigo: 'bg-perigo text-superficie hover:opacity-90',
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
      <input className="rounded border px-2 py-1.5 disabled:bg-realce" {...props} />
      {erro && <span className="text-xs text-perigo">{erro}</span>}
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
      <select className="rounded border bg-superficie px-2 py-1.5" {...props}>
        {children}
      </select>
    </label>
  );
}

export function Modal({
  titulo,
  aoFechar,
  children,
  larga = false,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  /** Formulários com muitos campos (ex.: local, produtor). */
  larga?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoFechar()}
    >
      <div className={`max-h-[95vh] w-full overflow-y-auto rounded bg-superficie shadow-xl ${larga ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h2 className="font-semibold">{titulo}</h2>
          <button onClick={aoFechar} className="text-suave hover:text-texto" aria-label="Fechar">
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
    <p className="rounded border border-perigo-borda bg-perigo-fundo px-3 py-2 text-sm text-perigo">
      {erro instanceof Error ? erro.message : String(erro)}
    </p>
  );
}

export const dataHora = (v?: string | null) =>
  v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '-';
