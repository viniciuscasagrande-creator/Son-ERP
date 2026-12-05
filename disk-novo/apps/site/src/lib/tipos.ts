export interface EventoVitrine {
  id: number;
  slug: string;
  nome: string;
  dataShow: string;
  status: 'PARA_VENDA' | 'ESGOTADO';
  classificacaoEtaria: number;
  local: { nome: string; cidade: string; uf: string };
  imagem: { url: string; largura: number | null; altura: number | null } | null;
  generos: { id: number; nome: string }[];
  aPartirDe: number | null;
}

export interface Vitrine {
  itens: EventoVitrine[];
  cidades: { cidade: string; uf: string }[];
  generos: { id: number; nome: string }[];
}

export interface LinhaPreco {
  areaId: number;
  area: string;
  descricao: string | null;
  cor: string | null;
  nominal: boolean;
  modalidadeId: number;
  modalidade: string;
  tipoModalidade: string;
  preco: number;
  taxa: number;
  total: number;
  disponibilidade: 'DISPONIVEL' | 'ULTIMOS' | 'ESGOTADO';
}

export interface EventoPagina {
  id: number;
  slug: string;
  nome: string;
  status: string;
  dataShow: string;
  aberturaCasa: string | null;
  classificacaoEtaria: number;
  descricao: string | null;
  avisoVenda: string | null;
  politicaEntrega: string | null;
  videoUrl: string | null;
  maxPorPedido: number | null;
  local: { nome: string; rua: string | null; numero: string | null; bairro: string | null; cidade: string; uf: string; cep: string | null };
  generos: { id: number; nome: string }[];
  imagens: { url: string; principal: boolean }[];
  banners: { url: string }[];
  vendas: { abertas: boolean; mensagem: string | null };
  linhas: LinhaPreco[];
  formasPagamento: { id: number; nome: string; tipo: 'PIX' | 'CREDITO' }[];
  modosEntrega: { id: number; nome: string; tipo: string; instrucoes: string | null }[];
}

export interface ItemCarrinho {
  areaId: number;
  modalidadeId: number;
  area: string;
  modalidade: string;
  nominal: boolean;
  total: number;
  quantidade: number;
}

export interface Carrinho {
  eventoId: number;
  slug: string;
  evento: string;
  dataShow: string;
  local: string;
  maxPorPedido: number | null;
  itens: ItemCarrinho[];
}

export interface ClienteSite {
  id: number;
  nome: string;
  cpf: string | null;
  email: string | null;
}

export interface PedidoSite {
  codigo: string;
  status: 'AGUARDANDO_PAGAMENTO' | 'PAGO' | 'CANCELADO_CLIENTE' | 'CANCELADO_EMPRESA' | 'ESTORNADO' | 'EXPIRADO';
  subtotal: number;
  taxas: number;
  total: number;
  quantidade: number;
  criadoEm: string;
  pagoEm: string | null;
  expiraEm: string | null;
  motivo: string | null;
  evento: { id: number; nome: string; slug: string; dataShow: string; local: { nome: string; cidade: string; uf: string } };
  modoEntrega: { nome: string; instrucoes: string | null } | null;
  itens: {
    area: string;
    modalidade: string;
    quantidade: number;
    totalUnitario: number;
    ingressos: { codigo: string; status: string; nomeTitular: string | null; qr: string | null }[];
  }[];
  pagamento: { forma: string; tipo: string; valor: number; parcelas: number; status: string; pix: string | null; codigoTransacao: string | null }[];
}
