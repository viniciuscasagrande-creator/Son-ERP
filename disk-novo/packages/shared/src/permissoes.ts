import type { TemaUsuario } from './enums';

// Chaves de permissão globais (perfil do usuário). As permissões por evento
// (tela "Produtores" do Sige) ficam em EventoResponsavel e entram na fase 4.

export const Permissoes = {
  CLIENTES_VER: 'clientes.ver',
  CLIENTES_EDITAR: 'clientes.editar',
  EVENTOS_VER: 'eventos.ver',
  EVENTOS_EDITAR: 'eventos.editar',
  VENDAS_VER: 'vendas.ver',
  VENDAS_CANCELAR: 'vendas.cancelar',
  CAIXA_OPERAR: 'caixa.operar',
  FINANCEIRO_VER: 'financeiro.ver',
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
  'financeiro.ver': { grupo: 'Financeiro', descricao: 'Borderô, despesas e repasses' },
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
}
