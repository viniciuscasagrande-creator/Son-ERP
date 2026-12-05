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

// ---------- Eventos (fase 4) ----------

export const StatusEventoRotulo: Record<StatusEvento, string> = {
  RASCUNHO: 'Rascunho',
  PARA_VENDA: 'Para venda',
  ESGOTADO: 'Esgotado',
  ENCERRADO: 'Encerrado',
  CANCELADO: 'Cancelado',
};

export const FormaVenda = {
  SETOR: 'SETOR',
  LUGAR_MARCADO: 'LUGAR_MARCADO',
} as const;
export type FormaVenda = (typeof FormaVenda)[keyof typeof FormaVenda];
export const FormaVendaRotulo: Record<FormaVenda, string> = {
  SETOR: 'Setor / pista',
  LUGAR_MARCADO: 'Lugar marcado',
};

/** Classificação indicativa (0 = livre). */
export const ClassificacoesEtarias = [0, 10, 12, 14, 16, 18] as const;
export const rotuloClassificacao = (idade: number) => (idade === 0 ? 'Livre' : `${idade} anos`);

/** Percentual do preço exigido por tipo: inteira 100%, meia 50% (Lei 12.933/2013), gratuidade 0%. */
export const PercentualFixoModalidade: Partial<Record<TipoModalidade, number>> = {
  INTEIRA: 100,
  MEIA: 50,
  GRATUIDADE: 0,
};

/** Devolve a mensagem de erro, ou null se o percentual combina com o tipo. */
export function erroPercentualModalidade(tipo: TipoModalidade, percentualPreco: number): string | null {
  const fixo = PercentualFixoModalidade[tipo];
  if (fixo !== undefined && percentualPreco !== fixo) {
    return `Modalidade do tipo ${TipoModalidadeRotulo[tipo]} deve ter ${fixo}% do preço da inteira`;
  }
  if (tipo === 'PROMOCIONAL' && (percentualPreco <= 0 || percentualPreco >= 100)) {
    return 'Promocional: use um percentual entre 1 e 99 (0 é gratuidade, 100 é inteira)';
  }
  return null;
}

/** INTERNO = equipe da Disk; PRODUTOR = acesso do produtor, que só vê os eventos em que é responsável. */
export const TipoUsuario = { INTERNO: 'INTERNO', PRODUTOR: 'PRODUTOR' } as const;
export type TipoUsuario = (typeof TipoUsuario)[keyof typeof TipoUsuario];
export const TipoUsuarioRotulo: Record<TipoUsuario, string> = { INTERNO: 'Equipe interna', PRODUTOR: 'Produtor' };

export const TipoImagemEvento = { GALERIA: 'GALERIA', BANNER: 'BANNER' } as const;
export type TipoImagemEvento = (typeof TipoImagemEvento)[keyof typeof TipoImagemEvento];

export const StatusDocumento = { PENDENTE: 'PENDENTE', APROVADO: 'APROVADO', RECUSADO: 'RECUSADO' } as const;
export type StatusDocumento = (typeof StatusDocumento)[keyof typeof StatusDocumento];
export const StatusDocumentoRotulo: Record<StatusDocumento, string> = {
  PENDENTE: 'Pendente',
  APROVADO: 'Aprovado',
  RECUSADO: 'Recusado',
};

// ---------- Vendas e caixa (fase 6) ----------

export const StatusPedido = {
  AGUARDANDO_PAGAMENTO: 'AGUARDANDO_PAGAMENTO',
  PAGO: 'PAGO',
  CANCELADO_CLIENTE: 'CANCELADO_CLIENTE',
  CANCELADO_EMPRESA: 'CANCELADO_EMPRESA',
  ESTORNADO: 'ESTORNADO',
  EXPIRADO: 'EXPIRADO',
} as const;
export type StatusPedido = (typeof StatusPedido)[keyof typeof StatusPedido];
export const StatusPedidoRotulo: Record<StatusPedido, string> = {
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  PAGO: 'Pago',
  CANCELADO_CLIENTE: 'Cancelado pelo cliente',
  CANCELADO_EMPRESA: 'Cancelado pela empresa',
  ESTORNADO: 'Estornado',
  EXPIRADO: 'Expirado (não pago)',
};

export const StatusPagamento = { PENDENTE: 'PENDENTE', PAGO: 'PAGO', ESTORNADO: 'ESTORNADO', RECUSADO: 'RECUSADO', CANCELADO: 'CANCELADO' } as const;
export type StatusPagamento = (typeof StatusPagamento)[keyof typeof StatusPagamento];
export const StatusPagamentoRotulo: Record<StatusPagamento, string> = { PENDENTE: 'Pendente', PAGO: 'Pago', ESTORNADO: 'Estornado', RECUSADO: 'Recusado', CANCELADO: 'Cancelado' };

export const TipoMovimentoCaixa = { VENDA: 'VENDA', SANGRIA: 'SANGRIA', SUPRIMENTO: 'SUPRIMENTO', ESTORNO: 'ESTORNO' } as const;
export type TipoMovimentoCaixa = (typeof TipoMovimentoCaixa)[keyof typeof TipoMovimentoCaixa];
export const TipoMovimentoCaixaRotulo: Record<TipoMovimentoCaixa, string> = {
  VENDA: 'Venda',
  SANGRIA: 'Sangria',
  SUPRIMENTO: 'Suprimento',
  ESTORNO: 'Estorno',
};

export const StatusIngresso = { VALIDO: 'VALIDO', UTILIZADO: 'UTILIZADO', CANCELADO: 'CANCELADO' } as const;
export type StatusIngresso = (typeof StatusIngresso)[keyof typeof StatusIngresso];
export const StatusIngressoRotulo: Record<StatusIngresso, string> = { VALIDO: 'Válido', UTILIZADO: 'Utilizado', CANCELADO: 'Cancelado' };

export const TipoIngresso = { VENDA: 'VENDA', CORTESIA: 'CORTESIA', PROMOTOR: 'PROMOTOR' } as const;
export type TipoIngresso = (typeof TipoIngresso)[keyof typeof TipoIngresso];
export const TipoIngressoRotulo: Record<TipoIngresso, string> = { VENDA: 'Venda', CORTESIA: 'Cortesia', PROMOTOR: 'Promotor' };

export const TipoPedido = { VENDA: 'VENDA', CORTESIA: 'CORTESIA', PROMOTOR: 'PROMOTOR' } as const;
export type TipoPedido = (typeof TipoPedido)[keyof typeof TipoPedido];
export const TipoPedidoRotulo: Record<TipoPedido, string> = { VENDA: 'Venda', CORTESIA: 'Cortesia', PROMOTOR: 'Tickets de promotor' };

/** Resultado de cada leitura na portaria. */
export const ResultadoLeitura = {
  LIBERADO: 'LIBERADO',
  JA_UTILIZADO: 'JA_UTILIZADO',
  CANCELADO: 'CANCELADO',
  OUTRO_EVENTO: 'OUTRO_EVENTO',
  NAO_PAGO: 'NAO_PAGO',
  INVALIDO: 'INVALIDO',
} as const;
export type ResultadoLeitura = (typeof ResultadoLeitura)[keyof typeof ResultadoLeitura];
export const ResultadoLeituraRotulo: Record<ResultadoLeitura, string> = {
  LIBERADO: 'Entrada liberada',
  JA_UTILIZADO: 'Ingresso já utilizado',
  CANCELADO: 'Ingresso cancelado',
  OUTRO_EVENTO: 'Ingresso de outro evento',
  NAO_PAGO: 'Pedido não pago',
  INVALIDO: 'Ingresso inválido',
};

/** Como o repasse foi pago ao produtor. */
export const FormaRepasse = { PIX: 'PIX', TED: 'TED', DINHEIRO: 'DINHEIRO', OUTRO: 'OUTRO' } as const;
export type FormaRepasse = (typeof FormaRepasse)[keyof typeof FormaRepasse];
export const FormaRepasseRotulo: Record<FormaRepasse, string> = { PIX: 'PIX', TED: 'TED / transferência', DINHEIRO: 'Dinheiro', OUTRO: 'Outro' };

/** Sugestões de categoria de despesa (o campo aceita qualquer texto). */
export const CategoriasDespesa = [
  'Aluguel do local',
  'ECAD',
  'Segurança',
  'Limpeza',
  'Bilheteria e portaria',
  'Divulgação',
  'Som e luz',
  'Impressão de ingressos',
  'Outros',
] as const;
