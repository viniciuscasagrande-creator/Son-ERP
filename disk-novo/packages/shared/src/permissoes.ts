import type { TemaUsuario, TipoUsuario } from './enums';

// Chaves de permissão globais (perfil do usuário). As permissões por evento
// (tela "Produtores" do Sige) ficam em PermissoesEvento, mais abaixo.

export const Permissoes = {
  CLIENTES_VER: 'clientes.ver',
  CLIENTES_EDITAR: 'clientes.editar',
  EVENTOS_VER: 'eventos.ver',
  EVENTOS_EDITAR: 'eventos.editar',
  VENDAS_VER: 'vendas.ver',
  VENDAS_CANCELAR: 'vendas.cancelar',
  CAIXA_OPERAR: 'caixa.operar',
  TICKET_CORTESIA: 'ticket.cortesia',
  TICKET_PROMOTOR: 'ticket.promotor',
  TICKET_VALIDAR: 'ticket.validar',
  FINANCEIRO_VER: 'financeiro.ver',
  FINANCEIRO_EDITAR: 'financeiro.editar',
  RELATORIOS_VER: 'relatorios.ver',
  USUARIOS_GERENCIAR: 'usuarios.gerenciar',
  AUDITORIA_VER: 'auditoria.ver',
  CADASTROS_EDITAR: 'cadastros.editar',
  CONFIGURACAO: 'configuracao',
} as const;
export type Permissao = (typeof Permissoes)[keyof typeof Permissoes];

// Rótulos e grupos para a tela de perfis.
export const PermissoesInfo: Record<Permissao, { grupo: string; descricao: string }> = {
  'clientes.ver': { grupo: 'Clientes', descricao: 'Pesquisar e ver clientes' },
  'clientes.editar': { grupo: 'Clientes', descricao: 'Cadastrar e editar clientes' },
  'eventos.ver': { grupo: 'Eventos', descricao: 'Pesquisar e ver eventos' },
  'eventos.editar': { grupo: 'Eventos', descricao: 'Cadastrar e editar eventos' },
  'vendas.ver': { grupo: 'Vendas', descricao: 'Pesquisar vendas' },
  'vendas.cancelar': { grupo: 'Vendas', descricao: 'Cancelar e estornar vendas' },
  'caixa.operar': { grupo: 'Caixa', descricao: 'Abrir, operar e fechar caixa' },
  'ticket.cortesia': { grupo: 'Ticket', descricao: 'Emitir e cancelar cortesias' },
  'ticket.promotor': { grupo: 'Ticket', descricao: 'Emitir, receber e devolver tickets de promotor' },
  'ticket.validar': { grupo: 'Ticket', descricao: 'Validar ingressos na portaria e consultar ingresso' },
  'financeiro.ver': { grupo: 'Financeiro', descricao: 'Ver borderô, despesas e repasses' },
  'financeiro.editar': { grupo: 'Financeiro', descricao: 'Lançar despesas, configurar e fechar borderô, registrar repasses' },
  'relatorios.ver': { grupo: 'Relatórios', descricao: 'Ver relatórios' },
  'usuarios.gerenciar': { grupo: 'Controle de Acesso', descricao: 'Gerenciar usuários e perfis' },
  'auditoria.ver': { grupo: 'Controle de Acesso', descricao: 'Ver log de alterações' },
  'cadastros.editar': {
    grupo: 'Configuração',
    descricao: 'Cadastros base: locais, produtores, pontos de venda, pagamentos, entregas, gêneros e modalidades',
  },
  configuracao: { grupo: 'Configuração', descricao: 'Configurações do sistema' },
};

export const todasPermissoes = Object.values(Permissoes) as Permissao[];

/** Dados do usuário logado devolvidos pela API (login e /auth/me). */
export interface UsuarioSessao {
  id: number;
  nome: string;
  login: string;
  perfil: string;
  permissoes: string[];
  tema: TemaUsuario;
  tipo: TipoUsuario;
  produtorId: number | null;
}

/**
 * Permissões por evento dos responsáveis do produtor (tela Produtores do Sige).
 * Cada uma passa a valer na fase da funcionalidade (borderô na 10, relatórios na 11...).
 */
export const PermissoesEvento = {
  AGENDAMENTOS: 'agendamentos',
  BORDERO: 'bordero',
  VENDAS: 'vendas',
  VALIDACAO: 'validacao',
  EDITAR_PRODUTOR: 'editar-produtor',
  REL_CORTESIAS: 'rel-cortesias',
  REL_CANCELADOS: 'rel-cancelados',
  REL_VENDAS: 'rel-vendas',
  REL_DIARIO: 'rel-diario',
  REL_FORMA_PAGAMENTO: 'rel-forma-pagamento',
  REL_RESERVADOS: 'rel-reservados',
  REL_TICKETS_PROMOTOR: 'rel-tickets-promotor',
  REL_FECHAMENTO: 'rel-fechamento',
  REL_VENDEDOR: 'rel-vendedor',
  REL_CLIENTE: 'rel-cliente',
  VER_DESPESAS: 'ver-despesas',
  EDITAR_PRECOS: 'editar-precos',
  EDITAR_AREAS: 'editar-areas',
  COMPARAR_EVENTOS: 'comparar-eventos',
  IMPRIMIR_TICKETS_PROMOTOR: 'imprimir-tickets-promotor',
  RECEBER_TICKETS_PROMOTOR: 'receber-tickets-promotor',
  CANCELAR_TICKETS_PROMOTOR: 'cancelar-tickets-promotor',
  IMPRIMIR_CORTESIAS: 'imprimir-cortesias',
} as const;
export type PermissaoEvento = (typeof PermissoesEvento)[keyof typeof PermissoesEvento];

export const PermissoesEventoInfo: Record<PermissaoEvento, { grupo: string; descricao: string }> = {
  agendamentos: { grupo: 'Evento', descricao: 'Agendamentos' },
  bordero: { grupo: 'Evento', descricao: 'Borderô' },
  vendas: { grupo: 'Evento', descricao: 'Vendas' },
  validacao: { grupo: 'Evento', descricao: 'Validação (portaria)' },
  'editar-produtor': { grupo: 'Evento', descricao: 'Editar produtor' },
  'comparar-eventos': { grupo: 'Evento', descricao: 'Comparar eventos' },
  'ver-despesas': { grupo: 'Financeiro', descricao: 'Ver despesas' },
  'editar-precos': { grupo: 'Financeiro', descricao: 'Editar preços' },
  'editar-areas': { grupo: 'Financeiro', descricao: 'Editar áreas' },
  'rel-cortesias': { grupo: 'Relatórios', descricao: 'Cortesias' },
  'rel-cancelados': { grupo: 'Relatórios', descricao: 'Cancelados' },
  'rel-vendas': { grupo: 'Relatórios', descricao: 'Vendas' },
  'rel-diario': { grupo: 'Relatórios', descricao: 'Diário' },
  'rel-forma-pagamento': { grupo: 'Relatórios', descricao: 'Por forma de pagamento' },
  'rel-reservados': { grupo: 'Relatórios', descricao: 'Reservados' },
  'rel-tickets-promotor': { grupo: 'Relatórios', descricao: 'Tickets de promotor' },
  'rel-fechamento': { grupo: 'Relatórios', descricao: 'Fechamento financeiro' },
  'rel-vendedor': { grupo: 'Relatórios', descricao: 'Por vendedor' },
  'rel-cliente': { grupo: 'Relatórios', descricao: 'Por cliente' },
  'imprimir-tickets-promotor': { grupo: 'Tickets', descricao: 'Imprimir tickets de promotor' },
  'receber-tickets-promotor': { grupo: 'Tickets', descricao: 'Receber tickets de promotor' },
  'cancelar-tickets-promotor': { grupo: 'Tickets', descricao: 'Cancelar tickets de promotor' },
  'imprimir-cortesias': { grupo: 'Tickets', descricao: 'Imprimir cortesias' },
};

export const todasPermissoesEvento = Object.values(PermissoesEvento) as PermissaoEvento[];
