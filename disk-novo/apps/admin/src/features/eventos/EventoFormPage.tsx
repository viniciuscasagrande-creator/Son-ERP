import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { dataCurta } from '../../lib/datas';
import { MensagemErro } from '../../components/ui';
import { StatusEventoSelo } from './StatusEventoSelo';
import { CadastroEventoAba } from './abas/CadastroEventoAba';
import { InformacoesAba } from './abas/InformacoesAba';
import { SiteAba } from './abas/SiteAba';
import { ClassificacaoAba } from './abas/ClassificacaoAba';
import { ProdutoresAba } from './abas/ProdutoresAba';
import { LogEventoAba } from './abas/LogEventoAba';
import type { Evento } from './tipos';

// Abas na mesma ordem do Sige. As que dependem de fases seguintes aparecem marcadas.
const abas = [
  { id: 'cadastro', titulo: 'Cadastro' },
  { id: 'imagens', titulo: 'Imagens', fase: '4b' },
  { id: 'informacoes', titulo: 'Informações' },
  { id: 'site', titulo: 'Site' },
  { id: 'classificacao', titulo: 'Classificação' },
  { id: 'produtores', titulo: 'Produtores' },
  { id: 'documentacao', titulo: 'Documentação', fase: '4b' },
  { id: 'estrutura', titulo: 'Estrutura', fase: '5' },
  { id: 'venda-rapida', titulo: 'Venda Rápida', fase: '5' },
  { id: 'agendamentos', titulo: 'Agendamentos', fase: '12' },
  { id: 'log', titulo: 'Log' },
] as const;

export interface AbaEventoProps {
  evento: Evento;
  podeEditar: boolean;
}

export function EventoFormPage() {
  const { id, aba = 'cadastro' } = useParams();
  const tem = useTemPermissao();
  const podeEditar = tem('eventos.editar');
  const consulta = useQuery({ queryKey: ['evento', Number(id)], queryFn: () => api<Evento>(`/eventos/${id}`) });
  const e = consulta.data;
  const atual = abas.find((a) => a.id === aba) ?? abas[0];

  return (
    <div>
      <Link to="/eventos" className="text-sm text-suave hover:underline">‹ Procurar eventos</Link>
      <MensagemErro erro={consulta.error} />
      {e && (
        <>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <h1 className="text-2xl font-semibold">{e.nome}</h1>
            <StatusEventoSelo status={e.status} />
          </div>
          <p className="mt-1 text-sm text-suave">
            Código {e.codigoLegado ?? e.id} · {dataCurta(e.dataShow)}{' '}
            {new Date(e.dataShow).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {e.local.nome} ({e.local.cidade}/{e.local.uf})
            {!podeEditar && ' · somente leitura'}
          </p>

          <div className="mt-4 flex flex-wrap gap-1 border-b">
            {abas.map((a) => (
              <Link
                key={a.id}
                to={`/eventos/${e.id}/${a.id}`}
                replace
                title={'fase' in a ? `Entra na fase ${a.fase}` : undefined}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                  atual.id === a.id
                    ? 'border-texto font-medium'
                    : `border-transparent hover:text-texto ${'fase' in a ? 'text-fraco' : 'text-suave'}`
                }`}
              >
                {a.titulo}
              </Link>
            ))}
          </div>

          <div className="mt-4">
            {'fase' in atual ? (
              <p className="text-suave">Esta aba entra na fase {atual.fase} do roadmap.</p>
            ) : (
              // key: ao recarregar o evento salvo, a aba recomeça com os dados novos.
              <div key={e.atualizadoEm}>
                {atual.id === 'cadastro' && <CadastroEventoAba evento={e} podeEditar={podeEditar} />}
                {atual.id === 'informacoes' && <InformacoesAba evento={e} podeEditar={podeEditar} />}
                {atual.id === 'site' && <SiteAba evento={e} podeEditar={podeEditar} />}
                {atual.id === 'classificacao' && <ClassificacaoAba evento={e} podeEditar={podeEditar} />}
                {atual.id === 'produtores' && <ProdutoresAba evento={e} podeEditar={podeEditar} />}
                {atual.id === 'log' && <LogEventoAba evento={e} podeEditar={podeEditar} />}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
