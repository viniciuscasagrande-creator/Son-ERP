import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { sessao, useSessao, useTemPermissao } from '../lib/sessao';
import { menu } from './menu';

/** Área logada: sem sessão manda para o login; com senha provisória, para a troca de senha. */
export function Layout() {
  const s = useSessao();
  const tem = useTemPermissao();
  const local = useLocation();
  const queryClient = useQueryClient();

  if (!s) return <Navigate to="/login" replace />;
  if (s.usuario.trocarSenha && local.pathname !== '/trocar-senha') {
    return <Navigate to="/trocar-senha" replace />;
  }

  const sair = () => {
    queryClient.clear();
    sessao.sair();
  };

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 bg-slate-900 text-slate-200">
        <div className="px-5 py-4 text-lg font-semibold text-white">Disk</div>
        <nav className="flex flex-col gap-0.5 px-2 pb-4">
          {!s.usuario.trocarSenha &&
            menu
              .filter((item) => tem(item.permissao))
              .map((item) => (
                <NavLink
                  key={item.rota}
                  to={item.rota}
                  end={item.rota === '/'}
                  className={({ isActive }) =>
                    `rounded px-3 py-2 text-sm ${
                      isActive ? 'bg-slate-700 text-white' : 'hover:bg-slate-800'
                    }`
                  }
                >
                  {item.titulo}
                </NavLink>
              ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b bg-white px-6 py-3 text-sm">
          <span>
            <span className="font-medium">{s.usuario.nome}</span>
            <span className="text-slate-500"> · {s.usuario.perfil}</span>
          </span>
          <Link to="/trocar-senha" className="text-slate-600 hover:underline">
            Trocar senha
          </Link>
          <button onClick={sair} className="text-slate-600 hover:underline">
            Sair
          </button>
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Bloqueia a página se o usuário não tiver a permissão (o menu já esconde, isto cobre URL digitada). */
export function ExigePermissao({ permissao, children }: { permissao?: string; children: React.ReactNode }) {
  const tem = useTemPermissao();
  if (!tem(permissao)) {
    return <p className="text-slate-500">Você não tem permissão para acessar esta página.</p>;
  }
  return <>{children}</>;
}
