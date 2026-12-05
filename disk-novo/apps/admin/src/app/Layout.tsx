import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { sessao, useSessao, useTemPermissao } from '../lib/sessao';
import { menu } from './menu';
import { Logo } from '../components/Logo';
import { SeletorTema } from '../components/SeletorTema';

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
      <aside className="w-60 shrink-0 bg-lateral text-lateral-texto border-r">
        <div className="px-5 py-5">
          <Logo className="h-6" />
        </div>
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
                      isActive ? 'bg-lateral-ativo text-lateral-ativo-texto font-medium' : 'hover:bg-lateral-hover'
                    }`
                  }
                >
                  {item.titulo}
                </NavLink>
              ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-end gap-4 border-b bg-superficie px-6 py-3 text-sm">
          <SeletorTema />
          <span>
            <span className="font-medium">{s.usuario.nome}</span>
            <span className="text-suave"> · {s.usuario.perfil}</span>
          </span>
          <Link to="/trocar-senha" className="text-suave hover:underline">
            Trocar senha
          </Link>
          <button onClick={sair} className="text-suave hover:underline">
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
export function ExigePermissao({ permissao, children }: { permissao?: string | readonly string[]; children: React.ReactNode }) {
  const tem = useTemPermissao();
  if (!tem(permissao)) {
    return <p className="text-suave">Você não tem permissão para acessar esta página.</p>;
  }
  return <>{children}</>;
}
