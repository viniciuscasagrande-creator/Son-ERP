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
