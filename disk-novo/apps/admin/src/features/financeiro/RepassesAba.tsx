import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { dinheiroParaCampo, FormaRepasse, FormaRepasseRotulo, formatarDinheiro, lerDinheiro } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Modal, Selecao } from '../../components/ui';
import { dataSimples, type FechamentoHistorico, type Repasse, type RespostaBordero } from './tipos';

/** Pagamentos ao produtor (adiantamentos antes do fechamento, acerto depois) e o histórico de fechamentos. */
export function RepassesAba({ r, podeEditar, aoMudar }: { r: RespostaBordero; podeEditar: boolean; aoMudar: () => void }) {
  const eventoId = r.evento.id;
  const repasses = useQuery({ queryKey: ['repasses', eventoId], queryFn: () => api<Repasse[]>(`/financeiro/eventos/${eventoId}/repasses`) });
  const historico = useQuery({ queryKey: ['fechamentos', eventoId], queryFn: () => api<FechamentoHistorico[]>(`/financeiro/eventos/${eventoId}/fechamentos`) });
  const [novo, setNovo] = useState(false);
  const [cancelando, setCancelando] = useState<Repasse | null>(null);
  const lista = repasses.data ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-suave">
            Repassado {formatarDinheiro(r.repassado)} de {formatarDinheiro(r.bordero.totais.repasse)} · saldo{' '}
            <strong className={r.saldo > 0 ? 'text-aviso' : r.saldo < 0 ? 'text-perigo' : 'text-texto'}>{formatarDinheiro(r.saldo)}</strong>
            {!r.fechamento && ' · antes do fechamento, todo repasse conta como adiantamento'}
          </p>
          {podeEditar && <Botao onClick={() => setNovo(true)}>Registrar repasse</Botao>}
        </div>
        <MensagemErro erro={repasses.error} />
        <div className="overflow-x-auto rounded border bg-superficie">
          <table className="w-full text-left text-sm">
            <thead className="bg-realce text-suave">
              <tr>
                {['Data', 'Produtor', 'Forma', 'Comprovante', 'Registrado por', 'Valor', ''].map((h, i) => (
                  <th key={i} className={`px-3 py-2 font-medium ${i === 5 ? 'text-right' : ''}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lista.map((x) => (
                <tr key={x.id} className={`border-t align-top ${x.canceladoEm ? 'text-suave' : ''}`}>
                  <td className="px-3 py-2 whitespace-nowrap">{dataSimples(x.pagoEm)}</td>
                  <td className="px-3 py-2">{x.produtor.nomeFantasia}</td>
                  <td className="px-3 py-2">{FormaRepasseRotulo[x.forma]}</td>
                  <td className="px-3 py-2">
                    {x.comprovante ?? '-'}
                    {x.observacao && <span className="block text-xs text-suave">{x.observacao}</span>}
                  </td>
                  <td className="px-3 py-2">
                    {x.registradoPor.nome}
                    <span className="block text-xs text-suave">{dataHora(x.criadoEm)}</span>
                  </td>
                  <td className={`px-3 py-2 text-right whitespace-nowrap ${x.canceladoEm ? 'line-through' : ''}`}>{formatarDinheiro(x.valor)}</td>
                  <td className="px-3 py-2 text-right">
                    {x.canceladoEm ? (
                      <span className="text-xs text-perigo" title={x.motivoCancelamento ?? ''}>
                        Cancelado por {x.canceladoPor?.nome}
                        <span className="block text-suave">{x.motivoCancelamento}</span>
                      </span>
                    ) : (
                      podeEditar && <button className="text-perigo hover:opacity-80" onClick={() => setCancelando(x)}>Cancelar</button>
                    )}
                  </td>
                </tr>
              ))}
              {lista.length === 0 && repasses.data && <tr><td colSpan={7} className="px-3 py-6 text-center text-suave">Nenhum repasse registrado.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {historico.data && historico.data.length > 0 && (
        <div>
          <h2 className="mb-2 font-medium">Histórico de fechamentos</h2>
          <div className="overflow-x-auto rounded border bg-superficie">
            <table className="w-full text-left text-sm">
              <thead className="bg-realce text-suave">
                <tr>{['Fechado em', 'Por', 'Repasse', 'Situação'].map((h, i) => <th key={h} className={`px-3 py-2 font-medium ${i === 2 ? 'text-right' : ''}`}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {historico.data.map((f) => (
                  <tr key={f.id} className="border-t align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{dataHora(f.fechadoEm)}</td>
                    <td className="px-3 py-2">{f.fechadoPor.nome}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{formatarDinheiro(f.repasse)}</td>
                    <td className="px-3 py-2">
                      {f.status === 'ATIVO' ? (
                        <span className="font-medium text-sucesso">Vigente</span>
                      ) : (
                        <span className="text-suave">
                          Reaberto em {dataHora(f.reabertoEm)} por {f.reabertoPor?.nome}
                          <span className="block text-xs">{f.motivoReabertura}</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {novo && (
        <RepasseModal
          r={r}
          aoFechar={() => setNovo(false)}
          aoSalvar={() => {
            setNovo(false);
            aoMudar();
          }}
        />
      )}
      {cancelando && (
        <CancelarModal
          repasse={cancelando}
          aoFechar={() => setCancelando(null)}
          aoSalvar={() => {
            setCancelando(null);
            aoMudar();
          }}
        />
      )}
    </div>
  );
}

function RepasseModal({ r, aoFechar, aoSalvar }: { r: RespostaBordero; aoFechar: () => void; aoSalvar: () => void }) {
  const principal = r.evento.produtores.find((p) => p.principal) ?? r.evento.produtores[0];
  const [form, setForm] = useState({
    produtorId: principal ? String(principal.id) : '',
    valor: r.saldo > 0 ? dinheiroParaCampo(r.saldo) : '',
    forma: 'PIX',
    pagoEm: new Date().toLocaleDateString('sv-SE'),
    comprovante: '',
    observacao: '',
  });
  const salvar = useMutation({
    mutationFn: () => {
      const valor = lerDinheiro(form.valor);
      if (!valor) throw new Error('Informe o valor');
      return enviar(`/financeiro/eventos/${r.evento.id}/repasses`, 'POST', { ...form, produtorId: form.produtorId ? Number(form.produtorId) : undefined, valor });
    },
    onSuccess: aoSalvar,
  });
  const campo = (nome: keyof typeof form) => ({ value: form[nome], onChange: (e: { target: { value: string } }) => setForm({ ...form, [nome]: e.target.value }) });
  return (
    <Modal titulo={r.fechamento ? 'Registrar repasse' : 'Registrar adiantamento'} aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); salvar.mutate(); }}>
        {r.evento.produtores.length === 0 ? (
          <p className="rounded bg-aviso-fundo px-3 py-2 text-sm text-aviso">O evento não tem produtor cadastrado (aba Produtores do evento).</p>
        ) : (
          <Selecao label="Produtor" {...campo('produtorId')}>
            {r.evento.produtores.map((p) => <option key={p.id} value={p.id}>{p.nomeFantasia}{p.principal ? ' (principal)' : ''}</option>)}
          </Selecao>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Valor (R$)" inputMode="decimal" autoFocus {...campo('valor')} />
          <Campo label="Pago em" type="date" {...campo('pagoEm')} />
        </div>
        <Selecao label="Forma" {...campo('forma')}>
          {Object.values(FormaRepasse).map((f) => <option key={f} value={f}>{FormaRepasseRotulo[f]}</option>)}
        </Selecao>
        <Campo label="Comprovante (ID da transação, nº do documento)" {...campo('comprovante')} />
        <Campo label="Observação" {...campo('observacao')} />
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={salvar.isPending || r.evento.produtores.length === 0}>Registrar</Botao>
        </div>
      </form>
    </Modal>
  );
}

function CancelarModal({ repasse, aoFechar, aoSalvar }: { repasse: Repasse; aoFechar: () => void; aoSalvar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const cancelar = useMutation({ mutationFn: () => enviar(`/financeiro/repasses/${repasse.id}/cancelar`, 'POST', { motivo }), onSuccess: aoSalvar });
  return (
    <Modal titulo="Cancelar repasse" aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); cancelar.mutate(); }}>
        <p className="text-sm">
          Repasse de {formatarDinheiro(repasse.valor)} em {dataSimples(repasse.pagoEm)} para {repasse.produtor.nomeFantasia}. O valor volta para o saldo.
        </p>
        <Campo label="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
        <MensagemErro erro={cancelar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Voltar</Botao>
          <Botao variante="perigo" disabled={cancelar.isPending}>Cancelar repasse</Botao>
        </div>
      </form>
    </Modal>
  );
}
