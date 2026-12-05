import { createBrowserRouter } from 'react-router-dom';
import { ExigePermissao, Layout } from './Layout';
import { menu } from './menu';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ClientesListPage } from '../features/clientes/ClientesListPage';
import { ClienteFormPage } from '../features/clientes/ClienteFormPage';
import { EventosListPage } from '../features/eventos/EventosListPage';
import { EventoFormPage } from '../features/eventos/EventoFormPage';
import { ConfiguracaoPage } from '../features/configuracao/ConfiguracaoPage';
import { ControleAcessoPage } from '../features/controle-acesso/ControleAcessoPage';
import { LoginPage } from '../features/auth/LoginPage';
import { TrocarSenhaPage } from '../features/auth/TrocarSenhaPage';
import { EmConstrucao } from '../components/EmConstrucao';
import { CaixaPage } from '../features/caixa/CaixaPage';
import { BilheteriaPage } from '../features/bilheteria/BilheteriaPage';
import { ImprimirPedidoPage } from '../features/vendas/ImprimirPedidoPage';
import { VendasPage } from '../features/vendas/VendasPage';
import { PedidoDetalhePage } from '../features/vendas/PedidoDetalhePage';
import { TicketPage } from '../features/ticket/TicketPage';
import { PortariaPage } from '../features/portaria/PortariaPage';
import { FinanceiroPage } from '../features/financeiro/FinanceiroPage';
import { FinanceiroEventoPage } from '../features/financeiro/FinanceiroEventoPage';
import { ImprimirBorderoPage } from '../features/financeiro/ImprimirBorderoPage';

const prontas: Record<string, React.ReactNode> = {
  '/': <DashboardPage />,
  '/clientes': <ClientesListPage />,
  '/eventos': <EventosListPage />,
  '/controle-acesso': <ControleAcessoPage />,
  '/configuracao': <ConfiguracaoPage />,
  '/caixa': <CaixaPage />,
  '/bilheteria': <BilheteriaPage />,
  '/vendas': <VendasPage />,
  '/ticket': <TicketPage />,
  '/financeiro': <FinanceiroPage />,
};

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  // Fora do layout: página só com os ingressos, para a impressora.
  { path: '/imprimir/pedido/:id', element: <ImprimirPedidoPage /> },
  { path: '/imprimir/pedidos', element: <ImprimirPedidoPage /> },
  { path: '/imprimir/bordero/:id', element: <ImprimirBorderoPage /> },
  // Portaria em tela cheia (sem menu lateral), pensada para celular.
  { path: '/portaria', element: <PortariaPage /> },
  {
    path: '/',
    element: <Layout />,
    children: [
      { path: 'trocar-senha', element: <TrocarSenhaPage /> },
      // Telas de detalhe (fora do menu). /clientes/novo abre o cadastro em branco.
      {
        path: 'clientes/:id',
        element: (
          <ExigePermissao permissao="clientes.ver">
            <ClienteFormPage />
          </ExigePermissao>
        ),
      },
      {
        path: 'vendas/:id',
        element: (
          <ExigePermissao permissao="vendas.ver">
            <PedidoDetalhePage />
          </ExigePermissao>
        ),
      },
      {
        path: 'eventos/:id/:aba?',
        element: (
          <ExigePermissao permissao="eventos.ver">
            <EventoFormPage />
          </ExigePermissao>
        ),
      },
      {
        path: 'ticket/lotes/:id',
        element: (
          <ExigePermissao permissao={['ticket.cortesia', 'ticket.promotor', 'vendas.ver']}>
            <PedidoDetalhePage />
          </ExigePermissao>
        ),
      },
      {
        path: 'financeiro/eventos/:id',
        element: (
          <ExigePermissao permissao="financeiro.ver">
            <FinanceiroEventoPage />
          </ExigePermissao>
        ),
      },
      ...menu.filter((item) => !item.telaCheia).map((item) => ({
        path: item.rota === '/' ? undefined : item.rota.slice(1),
        index: item.rota === '/',
        element: (
          <ExigePermissao permissao={item.permissao}>
            {prontas[item.rota] ?? <EmConstrucao titulo={item.titulo} fase={item.fase} />}
          </ExigePermissao>
        ),
      })),
    ],
  },
]);
