import { Permissoes, type Permissao } from '@disk/shared';

// Menu lateral: os mesmos módulos do Sige. Itens sem a permissão do usuário ficam ocultos.
export interface ItemMenu {
  rota: string;
  titulo: string;
  fase: number;
  /** Uma permissão ou uma lista (basta ter uma). */
  permissao?: Permissao | Permissao[];
  /** Abre fora do layout (sem menu lateral), para celular: ex. Portaria. */
  telaCheia?: boolean;
}

const P = Permissoes;

export const menu: ItemMenu[] = [
  { rota: '/', titulo: 'Início', fase: 0 },
  { rota: '/clientes', titulo: 'Clientes', fase: 2, permissao: P.CLIENTES_VER },
  { rota: '/eventos', titulo: 'Eventos', fase: 4, permissao: P.EVENTOS_VER },
  { rota: '/caixa', titulo: 'Caixa', fase: 6, permissao: P.CAIXA_OPERAR },
  { rota: '/bilheteria', titulo: 'Bilheteria', fase: 6, permissao: P.CAIXA_OPERAR },
  { rota: '/vendas', titulo: 'Vendas', fase: 7, permissao: P.VENDAS_VER },
  { rota: '/ecommerce', titulo: 'Ecommerce', fase: 8, permissao: P.CONFIGURACAO },
  { rota: '/ticket', titulo: 'Ticket', fase: 9, permissao: [P.TICKET_CORTESIA, P.TICKET_PROMOTOR, P.TICKET_VALIDAR] },
  { rota: '/portaria', titulo: 'Portaria', fase: 9, permissao: P.TICKET_VALIDAR, telaCheia: true },
  { rota: '/financeiro', titulo: 'Financeiro', fase: 10, permissao: P.FINANCEIRO_VER },
  { rota: '/relatorios', titulo: 'Relatórios', fase: 11, permissao: P.RELATORIOS_VER },
  { rota: '/entregas', titulo: 'Entregas', fase: 12, permissao: P.VENDAS_VER },
  { rota: '/estoque', titulo: 'Estoque', fase: 12, permissao: P.CONFIGURACAO },
  { rota: '/cartao', titulo: 'Cartão', fase: 12, permissao: P.CLIENTES_VER },
  { rota: '/ocorrencias', titulo: 'Ocorrências', fase: 12, permissao: P.CLIENTES_VER },
  { rota: '/mensagens', titulo: 'Mensagens', fase: 12, permissao: P.CLIENTES_EDITAR },
  { rota: '/banco-imagens', titulo: 'Banco de Imagens', fase: 12, permissao: P.EVENTOS_EDITAR },
  { rota: '/controle-acesso', titulo: 'Controle de Acesso', fase: 1, permissao: P.USUARIOS_GERENCIAR },
  { rota: '/configuracao', titulo: 'Configuração', fase: 3, permissao: P.CADASTROS_EDITAR },
];
