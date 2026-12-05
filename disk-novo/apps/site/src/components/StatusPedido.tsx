import type { PedidoSite } from '@/lib/tipos';

const nomes: Record<PedidoSite['status'], [string, string]> = {
  AGUARDANDO_PAGAMENTO: ['Aguardando pagamento', 'text-aviso'],
  PAGO: ['Confirmado', 'text-sucesso'],
  CANCELADO_CLIENTE: ['Cancelado', 'text-perigo'],
  CANCELADO_EMPRESA: ['Cancelado', 'text-perigo'],
  ESTORNADO: ['Estornado', 'text-perigo'],
  EXPIRADO: ['Expirado', 'text-suave'],
};

export function rotuloStatus(s: PedidoSite['status']) {
  const [nome, cor] = nomes[s];
  return <span className={`text-sm font-semibold ${cor}`}>{nome}</span>;
}
