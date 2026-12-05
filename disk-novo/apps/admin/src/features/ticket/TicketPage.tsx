import { useSearchParams } from 'react-router-dom';
import { useTemPermissao } from '../../lib/sessao';
import { EmitirTickets } from './EmitirTickets';
import { ConsultaIngressoAba } from './ConsultaIngressoAba';

const abas = [
  { chave: 'cortesias', titulo: 'Cortesias', permissao: 'ticket.cortesia' },
  { chave: 'promotores', titulo: 'Tickets de promotor', permissao: 'ticket.promotor' },
  { chave: 'consulta', titulo: 'Consultar ingresso', permissao: ['ticket.validar', 'vendas.ver'] },
] as const;

/** Menu Ticket do Sige: cortesias, tickets de promotor e consulta de um ingresso pelo código. */
export function TicketPage() {
  const tem = useTemPermissao();
  const [params, setParams] = useSearchParams();
  const visiveis = abas.filter((a) => tem(a.permissao));
  const atual = visiveis.find((a) => a.chave === params.get('aba')) ?? visiveis[0];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Ticket</h1>
      <div className="mt-4 mb-5 flex gap-1 border-b">
        {visiveis.map((a) => (
          <button
            key={a.chave}
            onClick={() => setParams({ aba: a.chave })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${a.chave === atual?.chave ? 'border-texto font-medium' : 'border-transparent text-suave hover:text-texto'}`}
          >
            {a.titulo}
          </button>
        ))}
      </div>
      {atual?.chave === 'cortesias' && <EmitirTickets key="CORTESIA" tipo="CORTESIA" />}
      {atual?.chave === 'promotores' && <EmitirTickets key="PROMOTOR" tipo="PROMOTOR" />}
      {atual?.chave === 'consulta' && <ConsultaIngressoAba />}
    </div>
  );
}
