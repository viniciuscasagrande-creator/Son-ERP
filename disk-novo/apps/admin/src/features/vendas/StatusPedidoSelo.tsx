import { StatusPedidoRotulo, type StatusPedido } from '@disk/shared';

const estilo: Record<StatusPedido, string> = {
  PAGO: 'text-sucesso',
  AGUARDANDO_PAGAMENTO: 'text-aviso',
  CANCELADO_CLIENTE: 'text-perigo',
  CANCELADO_EMPRESA: 'text-perigo',
  ESTORNADO: 'text-perigo',
  EXPIRADO: 'text-suave',
};

export function StatusPedidoSelo({ status }: { status: StatusPedido }) {
  return <span className={`whitespace-nowrap font-medium ${estilo[status]}`}>{StatusPedidoRotulo[status]}</span>;
}
