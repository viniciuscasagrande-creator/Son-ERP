import { ResultadoLeituraRotulo, type ResultadoLeitura } from '@disk/shared';
import type { ListaOffline, RespostaLeitura } from '../ticket/tipos';

// Portaria sem internet: a lista do evento e as leituras pendentes ficam no aparelho (localStorage).
// Sem a chave do servidor não dá para conferir a assinatura do QR offline; vale o código estar na lista.

const chaveLista = (eventoId: number) => `disk.portaria.lista.${eventoId}`;
const chaveFila = (eventoId: number) => `disk.portaria.fila.${eventoId}`;

export interface LeituraPendente {
  conteudo: string;
  lidoEm: string;
}

function ler<T>(chave: string): T | null {
  try {
    const v = localStorage.getItem(chave);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

export const listaOffline = (eventoId: number) => ler<ListaOffline>(chaveLista(eventoId));
export const salvarLista = (lista: ListaOffline) => localStorage.setItem(chaveLista(lista.eventoId), JSON.stringify(lista));
export const filaOffline = (eventoId: number) => ler<LeituraPendente[]>(chaveFila(eventoId)) ?? [];
export const salvarFila = (eventoId: number, fila: LeituraPendente[]) =>
  fila.length ? localStorage.setItem(chaveFila(eventoId), JSON.stringify(fila)) : localStorage.removeItem(chaveFila(eventoId));

/** "DI1.<código>.<assinatura>" ou o código digitado → código em maiúsculas. */
export function codigoDoConteudo(conteudo: string) {
  const t = conteudo.trim();
  const m = /^DI1\.([A-Z0-9]{6,20})\.[A-Za-z0-9_-]{16}$/.exec(t);
  if (m) return m[1];
  if (t.startsWith('DI1.')) return null;
  const c = t.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{6,20}$/.test(c) ? c : null;
}


/** Valida contra a lista baixada e guarda a leitura para sincronizar depois. */
export function lerOffline(eventoId: number, conteudo: string): RespostaLeitura | null {
  const lista = listaOffline(eventoId);
  if (!lista) return null;
  const codigo = codigoDoConteudo(conteudo);
  const x = codigo ? lista.ingressos.find((i) => i.codigo === codigo) : undefined;
  const lidoEm = new Date().toISOString();
  salvarFila(eventoId, [...filaOffline(eventoId), { conteudo, lidoEm }]);
  if (!x) return { resultado: 'INVALIDO', mensagem: `${ResultadoLeituraRotulo.INVALIDO} (não está na lista baixada)`, ingresso: null };
  const resultado: ResultadoLeitura =
    x.status === 'VALIDO' ? 'LIBERADO' : x.status === 'UTILIZADO' ? 'JA_UTILIZADO' : x.status === 'NAO_PAGO' ? 'NAO_PAGO' : 'CANCELADO';
  if (resultado === 'LIBERADO') {
    x.status = 'UTILIZADO';
    salvarLista(lista);
  }
  return {
    resultado,
    mensagem: ResultadoLeituraRotulo[resultado],
    validadoEm: resultado === 'JA_UTILIZADO' ? null : lidoEm,
    ingresso: {
      id: 0,
      codigo: x.codigo,
      tipo: x.tipo,
      titular: x.titular,
      evento: { id: eventoId, nome: '', dataShow: '' },
      area: { id: 0, nome: x.area, cor: null },
      modalidade: x.modalidade,
      meia: x.meia,
      pedido: { id: 0, codigo: '', status: 'PAGO', tipo: x.tipo, destinatario: null, cliente: null },
      validadoEm: null,
      validadoPor: null,
    },
  };
}
