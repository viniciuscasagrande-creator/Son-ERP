import { FormaVendaRotulo, StatusEventoRotulo, TipoModalidadeRotulo, type StatusEvento } from '@disk/shared';
import { LogEntidade } from '../../../components/LogEntidade';
import type { AbaEventoProps } from '../EventoFormPage';

// Nomes legíveis no lugar dos nomes técnicos (o Sige mostrava "Disk.Models.Sale.Modality[]").
const rotulos: Record<string, string> = {
  nome: 'Nome', slug: 'Nome amigável', status: 'Status', local: 'Local', grupo: 'Grupo',
  formaVenda: 'Forma de venda', dataShow: 'Previsão do show', aberturaCasa: 'Abertura da casa',
  inicioVenda: 'Início das vendas', fimVenda: 'Fim das vendas', maxPorPedido: 'Máximo por pedido',
  maxPorCpf: 'Máximo por CPF', classificacaoEtaria: 'Classificação etária', impressaoPeloSistema: 'Impressão pelo sistema',
  layoutImpressao: 'Layout de impressão', descricao: 'Descrição', obsInternas: 'Observações internas',
  avisoVenda: 'Aviso de venda', politicaEntrega: 'Políticas de entrega', avisoBordero: 'Aviso de borderô',
  promocao1: 'Promoção 1', promocao2: 'Promoção 2', videoUrl: 'Vídeo', acessoSomentePorLink: 'Acesso somente por link',
  preVendaAtiva: 'Pré-venda ativa', preVendaMascara: 'Máscara da pré-venda', preVendaFim: 'Fim da pré-venda',
  pontosVenda: 'Pontos de venda', formasPagamento: 'Formas de pagamento', modosEntrega: 'Modos de entrega',
  generos: 'Gêneros', produtores: 'Produtores', imagensGaleria: 'Imagens da galeria', imagensBanner: 'Banners',
};
const camposModalidade: Record<string, string> = {
  tipo: 'tipo', percentualPreco: '% do preço', percentualMaximo: 'cota máxima', taxaPorDentro: 'taxa por dentro',
  habilitada: 'habilitada', ordem: 'ordem',
};

const camposDocumento: Record<string, string> = { nome: 'nome', comentario: 'comentário', status: 'status' };

export function rotulo(campo: string) {
  const m = campo.match(/^modalidade (.+)\.(\w+)$/);
  if (m) return `Modalidade ${m[1]} · ${camposModalidade[m[2]] ?? m[2]}`;
  const d = campo.match(/^documento #(\d+)\.(\w+)$/);
  if (d) return `Documento ${d[1]} · ${camposDocumento[d[2]] ?? d[2]}`;
  const r = campo.match(/^responsavel (.+)$/);
  if (r) return `Responsável ${r[1]}`;
  return rotulos[campo] ?? campo;
}

export const acoes: Record<string, string> = {
  ...Object.fromEntries(Object.entries(StatusEventoRotulo).map(([s, r]) => [`STATUS_${s as StatusEvento}`, `Status: ${r}`])),
  IMAGEM_ENVIAR: 'Imagem enviada',
  IMAGEM_REMOVER: 'Imagem removida',
  DOCUMENTO_ENVIAR: 'Documento anexado',
};

export const valores: Record<string, string> = { ...StatusEventoRotulo, ...FormaVendaRotulo, ...TipoModalidadeRotulo };

export function LogEventoAba({ evento }: AbaEventoProps) {
  return <LogEntidade entidade="Evento" id={evento.id} rotuloCampo={rotulo} acoes={acoes} valores={valores} />;
}
