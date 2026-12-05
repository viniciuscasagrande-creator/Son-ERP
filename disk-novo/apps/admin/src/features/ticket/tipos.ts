import type { ResultadoLeitura, StatusIngresso, StatusPedido, TipoModalidade } from '@disk/shared';

export type TipoTicket = 'CORTESIA' | 'PROMOTOR';

export interface EventoTicket {
  id: number;
  nome: string;
  dataShow: string;
  status: string;
  local: { nome: string; cidade: string; uf: string };
}

export interface PainelTicket {
  evento: EventoTicket & { pontosVenda: { id: number; nome: string; tipo: string }[] };
  modalidades: { id: number; nome: string; tipo: TipoModalidade }[];
  areas: {
    id: number;
    nome: string;
    cor: string | null;
    nominal: boolean;
    bloqueada: boolean;
    disponivel: number;
    precos: { modalidadeId: number; valor: number }[];
  }[];
}

export interface LoteTicket {
  id: number;
  codigo: string;
  status: StatusPedido;
  destinatario: string | null;
  quantidade: number;
  total: number;
  criadoEm: string;
  evento: { id: number; nome: string; dataShow: string };
  vendedor: { nome: string } | null;
  areas: string;
  ingressos: { emitidos: number; validos: number; utilizados: number; cancelados: number };
}

export interface IngressoResumo {
  id: number;
  codigo: string;
  tipo: string;
  titular: string | null;
  evento: { id: number; nome: string; dataShow: string };
  area: { id: number; nome: string; cor: string | null };
  modalidade: string;
  meia: boolean;
  pedido: { id: number; codigo: string; status: StatusPedido; tipo: string; destinatario: string | null; cliente: { nome: string } | null };
  validadoEm: string | null;
  validadoPor: string | null;
}

export interface ConsultaIngresso extends IngressoResumo {
  status: StatusIngresso;
  impressoes: number;
  leituras: { id: number; resultado: ResultadoLeitura; lidoEm: string; offline: boolean; usuario: { nome: string } }[];
}

export interface RespostaLeitura {
  resultado: ResultadoLeitura;
  mensagem: string;
  ingresso: IngressoResumo | null;
  validadoEm?: string | null;
  validadoPor?: string | null;
  outroEvento?: { id: number; nome: string };
}

export interface EventoPortaria {
  id: number;
  nome: string;
  dataShow: string;
  aberturaCasa: string | null;
  status: string;
  local: { nome: string; cidade: string; uf: string };
}

export interface ResumoPortaria {
  total: number;
  entradas: number;
  areas: { area: string; total: number; entradas: number }[];
  ultimas: {
    id: number;
    codigoLido: string;
    resultado: ResultadoLeitura;
    lidoEm: string;
    offline: boolean;
    usuario: { nome: string };
    ingresso: { codigo: string; pedidoItem: { area: { nome: string } } } | null;
  }[];
}

export interface ListaOffline {
  eventoId: number;
  geradoEm: string;
  ingressos: { codigo: string; status: string; tipo: string; titular: string | null; area: string; modalidade: string; meia: boolean }[];
}
