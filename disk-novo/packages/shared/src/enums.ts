// Enums compartilhados entre API e front. Mantenha em sincronia com prisma/schema.prisma.

export const StatusCliente = {
  NORMAL: 'NORMAL',
  BLOQUEADO: 'BLOQUEADO',
  INATIVO: 'INATIVO',
} as const;
export type StatusCliente = (typeof StatusCliente)[keyof typeof StatusCliente];

export const OrigemCliente = {
  SITE: 'SITE',
  BALCAO: 'BALCAO',
  SAC: 'SAC',
} as const;
export type OrigemCliente = (typeof OrigemCliente)[keyof typeof OrigemCliente];

export const StatusEvento = {
  RASCUNHO: 'RASCUNHO',
  PARA_VENDA: 'PARA_VENDA',
  ESGOTADO: 'ESGOTADO',
  ENCERRADO: 'ENCERRADO',
  CANCELADO: 'CANCELADO',
} as const;
export type StatusEvento = (typeof StatusEvento)[keyof typeof StatusEvento];

/** Tema do painel escolhido pelo usuário. SISTEMA segue o tema do computador/celular. */
export const TemaUsuario = {
  CLARO: 'CLARO',
  ESCURO: 'ESCURO',
  SISTEMA: 'SISTEMA',
} as const;
export type TemaUsuario = (typeof TemaUsuario)[keyof typeof TemaUsuario];
export const TemaUsuarioRotulo: Record<TemaUsuario, string> = {
  CLARO: 'Claro',
  ESCURO: 'Escuro',
  SISTEMA: 'Sistema',
};

export const StatusPedido = {
  AGUARDANDO_PAGAMENTO: 'AGUARDANDO_PAGAMENTO',
  PAGO: 'PAGO',
  CANCELADO_CLIENTE: 'CANCELADO_CLIENTE',
  CANCELADO_EMPRESA: 'CANCELADO_EMPRESA',
  ESTORNADO: 'ESTORNADO',
} as const;
export type StatusPedido = (typeof StatusPedido)[keyof typeof StatusPedido];

export const StatusClienteRotulo: Record<StatusCliente, string> = {
  NORMAL: 'Normal',
  BLOQUEADO: 'Bloqueado',
  INATIVO: 'Inativo',
};

export const OrigemClienteRotulo: Record<OrigemCliente, string> = {
  SITE: 'Site',
  BALCAO: 'Balcão',
  SAC: 'SAC',
};

// ---------- Cadastros base (fase 3) ----------

export const TipoPontoVenda = {
  ONLINE: 'ONLINE',
  SAC: 'SAC',
  LOJA: 'LOJA',
  BILHETERIA_LOCAL: 'BILHETERIA_LOCAL',
} as const;
export type TipoPontoVenda = (typeof TipoPontoVenda)[keyof typeof TipoPontoVenda];
export const TipoPontoVendaRotulo: Record<TipoPontoVenda, string> = {
  ONLINE: 'Site / online',
  SAC: 'SAC (telefone)',
  LOJA: 'Loja física',
  BILHETERIA_LOCAL: 'Bilheteria do local',
};

export const TipoFormaPagamento = {
  DINHEIRO: 'DINHEIRO',
  CREDITO: 'CREDITO',
  DEBITO: 'DEBITO',
  PIX: 'PIX',
  VOUCHER: 'VOUCHER',
  OUTRO: 'OUTRO',
} as const;
export type TipoFormaPagamento = (typeof TipoFormaPagamento)[keyof typeof TipoFormaPagamento];
export const TipoFormaPagamentoRotulo: Record<TipoFormaPagamento, string> = {
  DINHEIRO: 'Dinheiro',
  CREDITO: 'Cartão de crédito',
  DEBITO: 'Cartão de débito',
  PIX: 'PIX',
  VOUCHER: 'Voucher / vale',
  OUTRO: 'Outro',
};

export const TipoModoEntrega = {
  E_TICKET: 'E_TICKET',
  IMPRESSO_EM_CASA: 'IMPRESSO_EM_CASA',
  RETIRADA: 'RETIRADA',
  ENTREGA_DOMICILIO: 'ENTREGA_DOMICILIO',
} as const;
export type TipoModoEntrega = (typeof TipoModoEntrega)[keyof typeof TipoModoEntrega];
export const TipoModoEntregaRotulo: Record<TipoModoEntrega, string> = {
  E_TICKET: 'E-ticket (celular)',
  IMPRESSO_EM_CASA: 'Impresso em casa',
  RETIRADA: 'Retirada',
  ENTREGA_DOMICILIO: 'Entrega em domicílio',
};

export const TipoModalidade = {
  INTEIRA: 'INTEIRA',
  MEIA: 'MEIA',
  GRATUIDADE: 'GRATUIDADE',
  PROMOCIONAL: 'PROMOCIONAL',
} as const;
export type TipoModalidade = (typeof TipoModalidade)[keyof typeof TipoModalidade];
export const TipoModalidadeRotulo: Record<TipoModalidade, string> = {
  INTEIRA: 'Inteira',
  MEIA: 'Meia-entrada',
  GRATUIDADE: 'Gratuidade',
  PROMOCIONAL: 'Promocional',
};

export const TipoConta = {
  CORRENTE: 'CORRENTE',
  POUPANCA: 'POUPANCA',
} as const;
export type TipoConta = (typeof TipoConta)[keyof typeof TipoConta];
export const TipoContaRotulo: Record<TipoConta, string> = {
  CORRENTE: 'Conta corrente',
  POUPANCA: 'Poupança',
};
