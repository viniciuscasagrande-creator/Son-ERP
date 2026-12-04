import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { useAplicarTema } from './lib/tema';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

/** Aplica o tema do usuário em todas as telas, inclusive no login. */
function Tema() {
  useAplicarTema();
  return null;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Tema />
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
