import type { TipoModalidade, TipoTaxa } from '@disk/shared';

export interface TaxaArea {
  pontoVendaId: number;
  tipo: TipoTaxa;
  valor: number;
  comissao: number;
}

export interface Area {
  id: number;
  paiId: number | null;
  nome: string;
  descricao: string | null;
  cor: string | null;
  ordem: number;
  quantidadeInicial: number;
  quantidadeDisponivel: number;
  bloqueada: boolean;
  nominal: boolean;
  folha: boolean;
  total: { inicial: number; disponivel: number };
  precos: { eventoModalidadeId: number; valor: number }[];
  taxas: TaxaArea[];
}

export interface ModalidadeEstrutura {
  id: number;
  nome: string;
  tipo: TipoModalidade;
  percentualPreco: number;
  taxaPorDentro: boolean;
  habilitada: boolean;
}

export interface Estrutura {
  id: number;
  modalidades: ModalidadeEstrutura[];
  pontosVenda: { id: number; nome: string; tipo: string }[];
  areas: Area[];
  vendaRapida: { id: number; areaId: number; eventoModalidadeId: number; ordem: number }[];
  total: { inicial: number; disponivel: number };
}

export interface LinhaPreco {
  areaId: number;
  area: string;
  modalidadeId: number;
  modalidade: string;
  vendavel: boolean;
  taxaPorDentro: boolean;
  taxaDe: string | null;
  preco: number;
  taxa: number;
  total: number;
  ingresso: number;
  comissao: number;
}

/** Áreas na ordem da árvore (pai, depois filhas), com o nível de cada uma. */
export function emOrdemDeArvore(areas: Area[]) {
  const saida: { area: Area; nivel: number }[] = [];
  const visitar = (paiId: number | null, nivel: number) => {
    for (const a of areas.filter((x) => x.paiId === paiId)) {
      saida.push({ area: a, nivel });
      visitar(a.id, nivel + 1);
    }
  };
  visitar(null, 0);
  return saida;
}

export function caminhoArea(areas: Area[], area: Area) {
  const nomes: string[] = [];
  for (let a: Area | undefined = area; a; a = areas.find((x) => x.id === a!.paiId)) nomes.unshift(a.nome);
  return nomes.join(' > ');
}
