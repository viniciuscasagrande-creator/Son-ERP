import { TemaUsuario, TemaUsuarioRotulo } from '@disk/shared';
import { escolherTema, useAplicarTema } from '../lib/tema';

// Ícones em traço, na cor do texto (emoji colorido quebraria a paleta cinza).
const tracos: Record<TemaUsuario, React.ReactNode> = {
  CLARO: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  ESCURO: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  SISTEMA: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
};
const Icone = ({ tema }: { tema: TemaUsuario }) => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {tracos[tema]}
  </svg>
);

/** Botões Claro / Escuro / Sistema. A escolha fica salva no cadastro do usuário. */
export function SeletorTema() {
  const tema = useAplicarTema();
  return (
    <div className="flex rounded border bg-realce p-0.5 text-xs" role="radiogroup" aria-label="Tema">
      {Object.values(TemaUsuario).map((t) => (
        <button
          key={t}
          role="radio"
          aria-checked={tema === t}
          title={t === 'SISTEMA' ? 'Seguir o tema do computador' : `Tema ${TemaUsuarioRotulo[t].toLowerCase()}`}
          onClick={() => escolherTema(t)}
          className={`flex items-center gap-1 rounded px-2 py-1 ${tema === t ? 'bg-superficie font-medium shadow-sm' : 'text-suave hover:text-texto'}`}
        >
          <Icone tema={t} /> {TemaUsuarioRotulo[t]}
        </button>
      ))}
    </div>
  );
}
