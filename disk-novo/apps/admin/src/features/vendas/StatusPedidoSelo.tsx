import { StatusPedidoRotulo, type StatusPedido } from '@disk/shared';

const estilo: Record<StatusPedido, string> = {
  PAGO: 'text-sucesso',
  AGUARDANDO_PAGAMENTO: 'text-aviso',
  CANCELADO_CLIENTE: 'text-perigo',
  CANCELADO_EMPRESA: 'text-perigo',
  ESTORNADO: 'text-perigo',
  EXPIRADO: 'text-suave',
};

/** Tickets de promotor: "aguardando pagamento" é o lote ainda com o promotor; "pago", o acerto feito. */
export function StatusPedidoSelo({ status, tipo }: { status: StatusPedido; tipo?: string }) {
  let rotulo = StatusPedidoRotulo[status];
  if (tipo === 'PROMOTOR' && status === 'AGUARDANDO_PAGAMENTO') rotulo = 'Com o promotor (a acertar)';
  else if (tipo === 'PROMOTOR' && status === 'PAGO') rotulo = 'Acertado';
  else if (tipo === 'CORTESIA' && status === 'PAGO') rotulo = 'Emitida';
  return <span className={`whitespace-nowrap font-medium ${estilo[status]}`}>{rotulo}</span>;
}
