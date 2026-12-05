import type { StatusIngresso, StatusPagamento, StatusPedido, TipoIngresso, TipoModalidade, TipoPedido } from '@disk/shared';

export interface IngressoPedido {
  id: number;
  codigo: string;
  qr: string;
  tipo: TipoIngresso;
  status: StatusIngresso;
  nomeTitular: string | null;
  cpfTitular: string | null;
  impressoes: number;
  impressoEm: string | null;
  validadoEm: string | null;
  validadoPor: { id: number; nome: string } | null;
}

export interface Pedido {
  id: number;
  codigo: string;
  status: StatusPedido;
  tipo: TipoPedido;
  destinatario: string | null;
  subtotal: number;
  taxas: number;
  desconto: number;
  total: number;
  quantidade: number;
  criadoEm: string;
  pagoEm: string | null;
  evento: {
    id: number;
    nome: string;
    dataShow: string;
    aberturaCasa: string | null;
    classificacaoEtaria: number;
    local: { nome: string; rua: string | null; numero: string | null; bairro: string | null; cidade: string; uf: string };
  };
  cliente: { id: number; nome: string; cpf: string | null; email: string | null; celular: string | null } | null;
  pontoVenda: { id: number; nome: string };
  vendedor: { id: number; nome: string } | null;
  caixaId: number | null;
  modoEntrega: { id: number; nome: string } | null;
  comissao: number;
  canceladoEm: string | null;
  canceladoPor: { id: number; nome: string } | null;
  motivoCancelamento: string | null;
  itens: {
    id: number;
    quantidade: number;
    valorUnitario: number;
    taxaUnitaria: number;
    totalUnitario: number;
    taxaPorDentro: boolean;
    area: { id: number; nome: string };
    modalidade: { id: number; nome: string; tipo: TipoModalidade };
    ingressos: IngressoPedido[];
  }[];
  pagamentos: {
    id: number;
    valor: number;
    valorRecebido: number | null;
    parcelas: number;
    autorizacao: string | null;
    codigoTransacao: string | null;
    status: StatusPagamento;
    formaPagamento: { id: number; nome: string; tipo: string };
  }[];
}

export interface ResumoCaixa {
  formas: { formaPagamentoId: number; nome: string; tipo: string; vendas: number; estornos: number; liquido: number }[];
  sangrias: number;
  suprimentos: number;
  totalVendas: number;
  pedidos: number;
  ingressos: number;
  dinheiroEsperado: number;
}

export interface Caixa {
  id: number;
  status: 'ABERTO' | 'FECHADO';
  abertoEm: string;
  fechadoEm: string | null;
  valorInicial: number;
  valorContado: number | null;
  valorEsperado: number | null;
  observacao: string | null;
  usuario: { id: number; nome: string; login: string };
  pontoVenda: { id: number; nome: string; tipo: string };
  resumo?: ResumoCaixa;
}

/** Linha da Pesquisa de Vendas. */
export interface PedidoResumo {
  id: number;
  codigo: string;
  status: StatusPedido;
  tipo: TipoPedido;
  destinatario: string | null;
  total: number;
  quantidade: number;
  criadoEm: string;
  cliente: { id: number; nome: string; cpf: string | null } | null;
  evento: { id: number; nome: string; dataShow: string };
  pontoVenda: { nome: string };
  vendedor: { nome: string } | null;
  pagamentos: { valor: number; status: StatusPagamento; formaPagamento: { nome: string } }[];
}

export interface PesquisaPedidos {
  itens: PedidoResumo[];
  total: number;
  page: number;
  pageSize: number;
  pagos: { pedidos: number; ingressos: number; valor: number };
}
