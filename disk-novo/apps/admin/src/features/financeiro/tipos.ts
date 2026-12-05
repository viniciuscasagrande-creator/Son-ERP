import type { FormaRepasse, TipoFormaPagamento, TotaisBordero } from '@disk/shared';

export interface EventoFinanceiro {
  id: number;
  nome: string;
  dataShow: string;
  status: string;
  local: { nome: string; cidade: string; uf: string };
  quantidade: number;
  liquidoIngressos: number;
  repasse: number;
  repassado: number;
  saldo: number;
  fechadoEm: string | null;
}

export interface ConfigBordero {
  issPercentual: number;
  taxaCredito: number;
  taxaDebito: number;
  taxaPix: number;
  observacoes: string | null;
}

export interface Bordero {
  geradoEm: string;
  config: ConfigBordero;
  totais: TotaisBordero;
  porArea: { area: string; modalidade: string; valorUnitario: number; quantidade: number; total: number }[];
  porPontoVenda: { pontoVenda: string; quantidade: number; ingressos: number; taxas: number }[];
  porFormaPagamento: { forma: string; tipo: TipoFormaPagamento; pagamentos: number; valor: number }[];
  recebido: number;
  promotorAcertado: { quantidade: number; valor: number };
  cortesias: { quantidade: number; porArea: { area: string; quantidade: number }[] };
  promotorEmAberto: { lotes: number; quantidade: number; valor: number };
  cancelados: { pedidos: number; quantidade: number; valor: number };
  lotacao: { capacidade: number; ocupados: number };
  despesas: { descricao: string; categoria: string; valor: number; data: string }[];
}

export interface RespostaBordero {
  evento: {
    id: number;
    nome: string;
    dataShow: string;
    status: string;
    avisoBordero: string | null;
    local: { nome: string; cidade: string; uf: string };
    produtores: { id: number; nomeFantasia: string; razaoSocial: string; documento: string | null; principal: boolean }[];
  };
  config: ConfigBordero;
  fechamento: { id: number; fechadoEm: string; fechadoPor: string; divergente: boolean; repasseAtual: number } | null;
  bordero: Bordero;
  repassado: number;
  saldo: number;
  podeVerDespesas: boolean;
}

export interface Despesa {
  id: number;
  descricao: string;
  categoria: string;
  valor: number;
  data: string;
  observacao: string | null;
  criadoPor: { nome: string };
}

export interface Repasse {
  id: number;
  valor: number;
  forma: FormaRepasse;
  pagoEm: string;
  comprovante: string | null;
  observacao: string | null;
  criadoEm: string;
  canceladoEm: string | null;
  motivoCancelamento: string | null;
  produtor: { id: number; nomeFantasia: string };
  registradoPor: { nome: string };
  canceladoPor: { nome: string } | null;
}

export interface FechamentoHistorico {
  id: number;
  status: 'ATIVO' | 'REABERTO';
  repasse: number;
  fechadoEm: string;
  fechadoPor: { nome: string };
  reabertoEm: string | null;
  reabertoPor: { nome: string } | null;
  motivoReabertura: string | null;
}

/** "2026-12-20" (coluna date) → "20/12/2026" sem passar por fuso. */
export const dataSimples = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
