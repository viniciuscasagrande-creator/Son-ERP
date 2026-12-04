import { useQuery } from '@tanstack/react-query';
import { api, type Pagina } from '../../lib/api';
import type { ItemCadastro } from './tipos';

/** Itens ativos de um cadastro base (Configuração) para listas de seleção. */
export function useCadastro(rota: string, { todos = false } = {}) {
  return useQuery({
    queryKey: [rota, 'selecao', todos],
    staleTime: 60_000,
    queryFn: async () =>
      (await api<Pagina<ItemCadastro>>(`${rota}?pageSize=200${todos ? '' : '&ativo=true'}`)).itens,
  });
}
