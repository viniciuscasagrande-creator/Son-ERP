import { StatusEventoRotulo, type StatusEvento } from '@disk/shared';

const estilo: Record<StatusEvento, string> = {
  RASCUNHO: 'bg-realce text-suave',
  PARA_VENDA: 'bg-sucesso-fundo text-sucesso',
  ESGOTADO: 'bg-aviso-fundo text-aviso',
  ENCERRADO: 'bg-realce text-fraco',
  CANCELADO: 'bg-perigo-fundo text-perigo',
};

export function StatusEventoSelo({ status }: { status: StatusEvento }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs whitespace-nowrap ${estilo[status]}`}>{StatusEventoRotulo[status]}</span>;
}
