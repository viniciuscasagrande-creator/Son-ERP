import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, enviar } from '../../../lib/api';
import { useSessao, useTemPermissao } from '../../../lib/sessao';
import type { Evento } from '../tipos';
import type { Estrutura } from './tipos';

export function useEstrutura(eventoId: number) {
  return useQuery({ queryKey: ['estrutura', eventoId], queryFn: () => api<Estrutura>(`/eventos/${eventoId}/estrutura`) });
}

/** Chamada que devolve a estrutura atualizada: atualiza a tela, a tabela de preços e o log. */
export function useAlterarEstrutura(eventoId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ caminho, metodo, corpo }: { caminho: string; metodo: string; corpo?: unknown }) =>
      enviar<Estrutura>(`/eventos/${eventoId}${caminho}`, metodo, corpo),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['estrutura', eventoId] });
      qc.invalidateQueries({ queryKey: ['precos', eventoId] });
      qc.invalidateQueries({ queryKey: ['auditoria', 'Evento', eventoId] });
    },
  });
}

/**
 * O que o usuário pode fazer na estrutura: equipe interna com `eventos.editar` faz tudo;
 * o produtor responsável, só o que as permissões por evento dele deixam (taxas e venda rápida nunca).
 */
export function usePodeNaEstrutura(e: Evento) {
  const tem = useTemPermissao();
  const produtor = useSessao()?.usuario.tipo === 'PRODUTOR';
  if (!produtor) {
    const pode = tem('eventos.editar');
    return { areas: pode, precos: pode, taxas: pode, vendaRapida: pode };
  }
  const minhas = e.responsaveis[0]?.permissoes ?? [];
  return { areas: minhas.includes('editar-areas'), precos: minhas.includes('editar-precos'), taxas: false, vendaRapida: false };
}
