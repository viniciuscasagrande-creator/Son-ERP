import type { Metadata } from 'next';
import { Cabecalho } from '@/components/Cabecalho';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Disk Ingressos', template: '%s | Disk Ingressos' },
  description: 'Ingressos para shows, teatro e eventos em Curitiba e região.',
};

// Aplica o tema antes de pintar a página (sem piscar claro → escuro).
const scriptTema = `try{var t=localStorage.getItem('disk.site.tema')||'sistema';if(t==='escuro'||(t==='sistema'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTema }} />
      </head>
      <body className="min-h-screen">
        <Cabecalho />
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <footer className="mt-12 border-t py-6 text-center text-xs text-suave">
          Disk Ingressos · Compra segura · Dúvidas? Fale com o SAC
        </footer>
      </body>
    </html>
  );
}
