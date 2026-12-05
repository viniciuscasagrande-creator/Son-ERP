import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatarDinheiro, formatarPercentual, lerPercentual } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { dataCurta } from '../../lib/datas';
import { Botao, Campo, dataHora, MensagemErro, Modal } from '../../components/ui';
import { BorderoAba } from './BorderoAba';
import { DespesasAba } from './DespesasAba';
import { RepassesAba } from './RepassesAba';
import type { ConfigBordero, RespostaBordero } from './tipos';

/** Financeiro de um evento: borderô, despesas e repasses, com configurar, fechar e reabrir. */
export function FinanceiroEventoPage() {
  const id = Number(useParams().id);
  const [params, setParams] = useSearchParams();
  const tem = useTemPermissao();
  const podeEditar = tem('financeiro.editar');
  const qc = useQueryClient();
  const [modal, setModal] = useState<'config' | 'fechar' | 'reabrir' | null>(null);
  const consulta = useQuery({ queryKey: ['bordero', id], queryFn: () => api<RespostaBordero>(`/financeiro/eventos/${id}/bordero`) });
  const atualizar = () => qc.invalidateQueries({ predicate: (q) => ['bordero', 'despesas', 'repasses', 'fechamentos', 'financeiro-eventos'].includes(String(q.queryKey[0])) });

  const fechar = useMutation({
    mutationFn: () => enviar(`/financeiro/eventos/${id}/fechamento`, 'POST'),
    onSuccess: () => {
      setModal(null);
      atualizar();
    },
  });

  if (consulta.error) return <MensagemErro erro={consulta.error} />;
  const r = consulta.data;
  if (!r) return <p className="text-suave">Carregando...</p>;
  const abas = [
    { chave: 'bordero', titulo: 'Borderô' },
    ...(r.podeVerDespesas ? [{ chave: 'despesas', titulo: `Despesas (${formatarDinheiro(r.bordero.totais.despesas)})` }] : []),
    { chave: 'repasses', titulo: 'Repasses' },
  ];
  const aba = abas.find((a) => a.chave === params.get('aba'))?.chave ?? 'bordero';
  const fechado = !!r.fechamento;

  return (
    <div>
      <Link to="/financeiro" className="text-sm text-suave hover:text-texto">← Financeiro</Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{r.evento.nome}</h1>
          <p className="text-sm text-suave">
            #{r.evento.id} · {dataCurta(r.evento.dataShow)} · {r.evento.local.nome}, {r.evento.local.cidade}/{r.evento.local.uf}
            {r.evento.produtores.length > 0 && <> · Produtor: {r.evento.produtores.map((p) => p.nomeFantasia).join(', ')}</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Botao variante="secundario" onClick={() => window.open(`/imprimir/bordero/${id}`, '_blank', 'width=900,height=900')}>Imprimir borderô</Botao>
          {podeEditar && !fechado && <Botao variante="secundario" onClick={() => setModal('config')}>Configurar borderô</Botao>}
          {podeEditar && !fechado && <Botao onClick={() => setModal('fechar')}>Fechar borderô</Botao>}
          {podeEditar && fechado && <Botao variante="secundario" onClick={() => setModal('reabrir')}>Reabrir</Botao>}
        </div>
      </div>

      <div className={`mt-4 rounded border px-4 py-3 text-sm ${fechado ? 'bg-sucesso-fundo' : 'bg-superficie'}`}>
        {fechado ? (
          <span>
            <strong className="text-sucesso">Borderô fechado</strong> em {dataHora(r.fechamento!.fechadoEm)} por {r.fechamento!.fechadoPor}. Os números abaixo são os do fechamento; despesas e configuração estão travadas.
          </span>
        ) : (
          <span><strong>Borderô aberto</strong>: os números mudam com as vendas e despesas até o fechamento.</span>
        )}
      </div>
      {r.fechamento?.divergente && (
        <div className="mt-2 rounded border border-aviso-borda bg-aviso-fundo px-4 py-3 text-sm text-aviso">
          As vendas ou despesas mudaram depois do fechamento: o repasse hoje seria <strong>{formatarDinheiro(r.fechamento.repasseAtual)}</strong>. Reabra e feche de novo para atualizar.
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Cartao titulo="Ingressos vendidos" valor={String(r.bordero.totais.quantidade)} detalhe={`${r.bordero.cortesias.quantidade} cortesia(s) à parte`} />
        <Cartao titulo="Líquido dos ingressos" valor={formatarDinheiro(r.bordero.totais.liquidoIngressos)} />
        <Cartao titulo="Repasse ao produtor" valor={formatarDinheiro(r.bordero.totais.repasse)} destaque={r.bordero.totais.repasse < 0 ? 'perigo' : undefined} />
        <Cartao
          titulo="Saldo a repassar"
          valor={formatarDinheiro(r.saldo)}
          detalhe={`${formatarDinheiro(r.repassado)} já repassado`}
          destaque={r.saldo > 0 ? 'aviso' : r.saldo < 0 ? 'perigo' : undefined}
        />
      </div>

      <div className="mt-5 mb-4 flex gap-1 border-b">
        {abas.map((a) => (
          <button
            key={a.chave}
            onClick={() => setParams({ aba: a.chave })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${a.chave === aba ? 'border-texto font-medium' : 'border-transparent text-suave hover:text-texto'}`}
          >
            {a.titulo}
          </button>
        ))}
      </div>
      {aba === 'bordero' && <BorderoAba r={r} />}
      {aba === 'despesas' && <DespesasAba eventoId={id} podeEditar={podeEditar && !fechado} aoMudar={atualizar} />}
      {aba === 'repasses' && <RepassesAba r={r} podeEditar={podeEditar} aoMudar={atualizar} />}

      {modal === 'config' && <ConfigModal eventoId={id} atual={r.config} aoFechar={() => setModal(null)} aoSalvar={() => { setModal(null); atualizar(); }} />}
      {modal === 'fechar' && (
        <Modal titulo="Fechar borderô" aoFechar={() => setModal(null)}>
          <p className="text-sm">
            O repasse fica congelado em <strong>{formatarDinheiro(r.bordero.totais.repasse)}</strong> e as despesas e a configuração ficam travadas.
            Dá para reabrir depois, com um motivo, se algo mudar.
          </p>
          <div className="mt-3"><MensagemErro erro={fechar.error} /></div>
          <div className="mt-4 flex justify-end gap-2">
            <Botao variante="secundario" onClick={() => setModal(null)}>Voltar</Botao>
            <Botao disabled={fechar.isPending} onClick={() => fechar.mutate()}>Fechar borderô</Botao>
          </div>
        </Modal>
      )}
      {modal === 'reabrir' && <ReabrirModal eventoId={id} aoFechar={() => setModal(null)} aoSalvar={() => { setModal(null); atualizar(); }} />}
    </div>
  );
}

function Cartao({ titulo, valor, detalhe, destaque }: { titulo: string; valor: string; detalhe?: string; destaque?: 'aviso' | 'perigo' }) {
  return (
    <div className="rounded border bg-superficie px-4 py-3">
      <div className="text-xs text-suave">{titulo}</div>
      <div className={`mt-1 text-xl font-semibold ${destaque === 'aviso' ? 'text-aviso' : destaque === 'perigo' ? 'text-perigo' : ''}`}>{valor}</div>
      {detalhe && <div className="text-xs text-suave">{detalhe}</div>}
    </div>
  );
}

function ConfigModal({ eventoId, atual, aoFechar, aoSalvar }: { eventoId: number; atual: ConfigBordero; aoFechar: () => void; aoSalvar: () => void }) {
  const campos = [
    { chave: 'issPercentual', titulo: 'ISS / imposto retido sobre os ingressos' },
    { chave: 'taxaCredito', titulo: 'Custo do cartão de crédito' },
    { chave: 'taxaDebito', titulo: 'Custo do cartão de débito' },
    { chave: 'taxaPix', titulo: 'Custo do PIX' },
  ] as const;
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.chave, formatarPercentual(atual[c.chave]).replace('%', '').trim()])),
  );
  const [obs, setObs] = useState(atual.observacoes ?? '');
  const salvar = useMutation({
    mutationFn: () => {
      const dados: Record<string, number> = {};
      for (const c of campos) {
        const v = form[c.chave].trim() ? lerPercentual(form[c.chave]) : 0;
        if (v === null || Number.isNaN(v)) throw new Error(`${c.titulo}: percentual inválido`);
        dados[c.chave] = v;
      }
      return enviar(`/financeiro/eventos/${eventoId}/bordero/config`, 'PUT', { ...dados, observacoes: obs });
    },
    onSuccess: aoSalvar,
  });
  return (
    <Modal titulo="Configurar borderô" aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}>
        <p className="text-sm text-suave">
          Percentuais descontados do repasse. O custo dos pagamentos incide só sobre a parte do produtor (sem a taxa de conveniência).
        </p>
        {campos.map((c) => (
          <Campo key={c.chave} label={`${c.titulo} (%)`} inputMode="decimal" value={form[c.chave]} onChange={(e) => setForm({ ...form, [c.chave]: e.target.value })} />
        ))}
        <label className="flex flex-col gap-1 text-sm">
          Observações (saem no borderô impresso)
          <textarea className="rounded border bg-superficie px-2 py-1.5" rows={3} maxLength={1000} value={obs} onChange={(e) => setObs(e.target.value)} />
        </label>
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={salvar.isPending}>Salvar</Botao>
        </div>
      </form>
    </Modal>
  );
}

function ReabrirModal({ eventoId, aoFechar, aoSalvar }: { eventoId: number; aoFechar: () => void; aoSalvar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const reabrir = useMutation({ mutationFn: () => enviar(`/financeiro/eventos/${eventoId}/fechamento/reabrir`, 'POST', { motivo }), onSuccess: aoSalvar });
  return (
    <Modal titulo="Reabrir borderô" aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); reabrir.mutate(); }}>
        <p className="text-sm text-suave">O fechamento atual fica no histórico. Os repasses já feitos continuam valendo.</p>
        <Campo label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
        <MensagemErro erro={reabrir.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={reabrir.isPending}>Reabrir</Botao>
        </div>
      </form>
    </Modal>
  );
}
