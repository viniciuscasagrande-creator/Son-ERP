import type { FormaVenda, StatusDocumento, StatusEvento, TipoImagemEvento, TipoModalidade } from '@disk/shared';

export interface EventoResumo {
  id: number;
  codigoLegado: number | null;
  nome: string;
  dataShow: string;
  status: StatusEvento;
  local: { id: number; nome: string; cidade: string; uf: string };
  grupo: { id: number; nome: string } | null;
}

export interface EventoModalidade {
  id?: number;
  modalidadeModeloId?: number | null;
  nome: string;
  tipo: TipoModalidade;
  percentualPreco: number;
  percentualMaximo: number | null;
  taxaPorDentro: boolean;
  habilitada: boolean;
  ordem: number;
}

interface ComDataLimite {
  dataLimite: string | null;
}

export interface Evento extends EventoResumo {
  slug: string;
  localId: number;
  grupoId: number | null;
  formaVenda: FormaVenda;
  aberturaCasa: string | null;
  inicioVenda: string | null;
  fimVenda: string | null;
  maxPorPedido: number | null;
  maxPorCpf: number | null;
  classificacaoEtaria: number;
  impressaoPeloSistema: boolean;
  layoutImpressao: string | null;
  descricao: string | null;
  obsInternas: string | null;
  avisoVenda: string | null;
  politicaEntrega: string | null;
  avisoBordero: string | null;
  promocao1: string | null;
  promocao2: string | null;
  videoUrl: string | null;
  acessoSomentePorLink: boolean;
  preVendaAtiva: boolean;
  preVendaMascara: string | null;
  preVendaFim: string | null;
  criadoEm: string;
  atualizadoEm: string;
  modalidades: EventoModalidade[];
  pontosVenda: { pontoVenda: { id: number; nome: string; tipo: string } }[];
  formasPagamento: (ComDataLimite & { formaPagamento: { id: number; nome: string } })[];
  modosEntrega: (ComDataLimite & { modoEntrega: { id: number; nome: string } })[];
  generos: { genero: { id: number; nome: string } }[];
  produtores: { principal: boolean; produtor: { id: number; nomeFantasia: string; sigla: string | null } }[];
  responsaveis: EventoResponsavel[];
  imagens: EventoImagem[];
  documentos: EventoDocumento[];
}

export interface EventoResponsavel {
  id: number;
  usuarioId: number;
  produtorId: number;
  permissoes: string[];
  usuario: { id: number; nome: string; login: string; ativo: boolean };
  produtor: { id: number; nomeFantasia: string };
}

export interface EventoImagem {
  id: number;
  tipo: TipoImagemEvento;
  principal: boolean;
  ordem: number;
  chave: string;
  nomeOriginal: string;
  tamanho: number;
  largura: number | null;
  altura: number | null;
}

export interface EventoDocumento {
  id: number;
  nome: string;
  comentario: string | null;
  status: StatusDocumento;
  nomeArquivo: string;
  tamanho: number;
  enviadoPor: string | null;
  criadoEm: string;
}

/** Item de cadastro base usado nas listas de seleção. */
export interface ItemCadastro {
  id: number;
  nome: string;
  ativo: boolean;
  [campo: string]: unknown;
}
