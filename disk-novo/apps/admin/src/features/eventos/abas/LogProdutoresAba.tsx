import { LogEntidade } from '../../../components/LogEntidade';
import type { AbaEventoProps } from '../EventoFormPage';
import { acoes, useRotuloLog, valores } from './LogEventoAba';

/** O que os usuários de produtor fizeram neste evento (borderô, relatórios, tickets... nas próximas fases). */
export function LogProdutoresAba({ evento }: AbaEventoProps) {
  return (
    <div>
      <p className="mb-3 text-sm text-suave">
        Ações feitas pelos usuários de produtor (responsáveis) neste evento.
      </p>
      <LogEntidade
        entidade="Evento"
        id={evento.id}
        rota={`/eventos/${evento.id}/log-produtores?pageSize=200`}
        rotuloCampo={useRotuloLog(evento.id)}
        acoes={acoes}
        valores={valores}
        vazio="Nenhuma ação de produtor neste evento."
      />
    </div>
  );
}
