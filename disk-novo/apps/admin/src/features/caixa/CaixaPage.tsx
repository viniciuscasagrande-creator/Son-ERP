import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatarDinheiro, lerDinheiro, TipoMovimentoCaixaRotulo, type TipoMovimentoCaixa } from '@disk/shared';
import { api, enviar, type Pagina } from '../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Modal, Selecao } from '../../components/ui';
import { useCadastro } from '../eventos/useCadastro';
import type { Caixa } from '../vendas/tipos';

export function useCaixaAtual() {
  return useQuery({ queryKey: ['caixa', 'atual'], queryFn: async () => (await api<{ caixa: Caixa | null }>('/caixa/atual')).caixa });
}

export function CaixaPage() {
  const atual = useCaixaAtual();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Caixa</h1>
      <MensagemErro erro={atual.error} />
      {atual.isSuccess && (atual.data ? <CaixaAberto caixa={atual.data} /> : <AbrirCaixa />)}
      <Historico />
    </div>
  );
}

function CampoDinheiro({ label, valor, aoMudar, autoFocus }: { label: string; valor: string; aoMudar: (v: string) => void; autoFocus?: boolean }) {
  const v = lerDinheiro(valor);
  return (
    <Campo
      label={label}
      inputMode="decimal"
      placeholder="0,00"
      value={valor}
      autoFocus={autoFocus}
      onChange={(e) => aoMudar(e.target.value)}
      erro={v !== null && Number.isNaN(v) ? 'Valor inválido' : undefined}
    />
  );
}

function useAtualizarCaixa() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['caixa'] });
  };
}

function AbrirCaixa() {
  const pontos = useCadastro('/pontos-venda');
  const atualizar = useAtualizarCaixa();
  const [ponto, setPonto] = useState(0);
  const [valor, setValor] = useState('');
  const abrir = useMutation({
    mutationFn: () => enviar('/caixa/abrir', 'POST', { pontoVendaId: ponto, valorInicial: lerDinheiro(valor) ?? 0 }),
    onSuccess: atualizar,
  });
  const validos = (pontos.data ?? []).filter((p) => p.tipo !== 'ONLINE');
  return (
    <section className="max-w-lg rounded border bg-superficie p-4">
      <h2 className="font-medium">Abrir caixa</h2>
      <p className="mt-0.5 text-xs text-suave">Informe onde você está vendendo e o troco que está na gaveta.</p>
      <form
        className="mt-3 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          abrir.mutate();
        }}
      >
        <Selecao label="Ponto de venda" value={ponto} onChange={(e) => setPonto(Number(e.target.value))}>
          <option value={0} disabled>Selecione...</option>
          {validos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </Selecao>
        <CampoDinheiro label="Troco inicial (R$)" valor={valor} aoMudar={setValor} />
        <MensagemErro erro={abrir.error} />
        <div>
          <Botao disabled={!ponto || Number.isNaN(lerDinheiro(valor)) || abrir.isPending}>Abrir caixa</Botao>
        </div>
      </form>
    </section>
  );
}

function Indicador({ titulo, valor, destaque }: { titulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="rounded border bg-superficie p-3">
      <p className="text-xs text-suave">{titulo}</p>
      <p className={`mt-1 tabular-nums ${destaque ? 'text-2xl font-semibold' : 'text-xl'}`}>{valor}</p>
    </div>
  );
}

function CaixaAberto({ caixa: c }: { caixa: Caixa }) {
  const [modal, setModal] = useState<'SANGRIA' | 'SUPRIMENTO' | 'FECHAR' | null>(null);
  const r = c.resumo!;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <p className="font-medium">
            Caixa {c.id} · {c.pontoVenda.nome}
          </p>
          <p className="text-sm text-suave">
            Aberto em {dataHora(c.abertoEm)} por {c.usuario.nome} · troco inicial {formatarDinheiro(c.valorInicial)}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link to="/bilheteria" className="rounded bg-primario px-4 py-2 text-sm text-primario-texto hover:bg-primario-hover">
            Ir para a bilheteria
          </Link>
          <Botao variante="secundario" onClick={() => setModal('SANGRIA')}>Sangria</Botao>
          <Botao variante="secundario" onClick={() => setModal('SUPRIMENTO')}>Suprimento</Botao>
          <Botao variante="secundario" onClick={() => setModal('FECHAR')}>Fechar caixa</Botao>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador titulo="Vendas" valor={formatarDinheiro(r.totalVendas)} destaque />
        <Indicador titulo="Dinheiro na gaveta (esperado)" valor={formatarDinheiro(r.dinheiroEsperado)} destaque />
        <Indicador titulo="Pedidos" valor={String(r.pedidos)} />
        <Indicador titulo="Ingressos" valor={String(r.ingressos)} />
      </div>

      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              <th className="px-3 py-2 font-medium">Forma de pagamento</th>
              <th className="px-3 py-2 text-right font-medium">Vendas</th>
              <th className="px-3 py-2 text-right font-medium">Estornos</th>
              <th className="px-3 py-2 text-right font-medium">Líquido</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {r.formas.map((f) => (
              <tr key={f.formaPagamentoId} className="border-t">
                <td className="px-3 py-2">{f.nome}</td>
                <td className="px-3 py-2 text-right">{formatarDinheiro(f.vendas)}</td>
                <td className="px-3 py-2 text-right text-suave">{formatarDinheiro(f.estornos)}</td>
                <td className="px-3 py-2 text-right font-medium">{formatarDinheiro(f.liquido)}</td>
              </tr>
            ))}
            {r.formas.length === 0 && (
              <tr><td colSpan={4} className="px-3 py-4 text-center text-suave">Nenhuma venda ainda.</td></tr>
            )}
            <tr className="border-t text-suave">
              <td className="px-3 py-2">Sangrias / suprimentos</td>
              <td className="px-3 py-2 text-right" colSpan={3}>
                − {formatarDinheiro(r.sangrias)} / + {formatarDinheiro(r.suprimentos)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {(modal === 'SANGRIA' || modal === 'SUPRIMENTO') && <Movimento tipo={modal} aoFechar={() => setModal(null)} />}
      {modal === 'FECHAR' && <Fechar esperado={r.dinheiroEsperado} aoFechar={() => setModal(null)} />}
    </section>
  );
}

function Movimento({ tipo, aoFechar }: { tipo: 'SANGRIA' | 'SUPRIMENTO'; aoFechar: () => void }) {
  const atualizar = useAtualizarCaixa();
  const [valor, setValor] = useState('');
  const [descricao, setDescricao] = useState('');
  const salvar = useMutation({
    mutationFn: () => enviar('/caixa/movimento', 'POST', { tipo, valor: lerDinheiro(valor), descricao }),
    onSuccess: () => {
      atualizar();
      aoFechar();
    },
  });
  const v = lerDinheiro(valor);
  return (
    <Modal titulo={tipo === 'SANGRIA' ? 'Sangria (retirar dinheiro)' : 'Suprimento (colocar dinheiro)'} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate();
        }}
      >
        <CampoDinheiro label="Valor (R$)" valor={valor} aoMudar={setValor} autoFocus />
        <Campo label="Motivo" value={descricao} maxLength={300} onChange={(e) => setDescricao(e.target.value)} placeholder={tipo === 'SANGRIA' ? 'Ex.: levado ao cofre' : 'Ex.: troco extra'} />
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={!v || Number.isNaN(v) || salvar.isPending}>Confirmar</Botao>
        </div>
      </form>
    </Modal>
  );
}

function Fechar({ esperado, aoFechar }: { esperado: number; aoFechar: () => void }) {
  const atualizar = useAtualizarCaixa();
  const [valor, setValor] = useState('');
  const [obs, setObs] = useState('');
  const contado = lerDinheiro(valor);
  const fechar = useMutation({
    mutationFn: () => enviar('/caixa/fechar', 'POST', { valorContado: contado, observacao: obs }),
    onSuccess: () => {
      atualizar();
      aoFechar();
    },
  });
  const diferenca = contado !== null && !Number.isNaN(contado) ? contado - esperado : null;
  return (
    <Modal titulo="Fechar caixa" aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          fechar.mutate();
        }}
      >
        <p className="text-sm">
          Dinheiro esperado na gaveta: <strong className="tabular-nums">{formatarDinheiro(esperado)}</strong>
        </p>
        <CampoDinheiro label="Dinheiro contado (R$)" valor={valor} aoMudar={setValor} autoFocus />
        {diferenca !== null && (
          <p className={`text-sm ${diferenca === 0 ? 'text-sucesso' : 'text-aviso'}`}>
            {diferenca === 0 ? 'Confere.' : diferenca > 0 ? `Sobra de ${formatarDinheiro(diferenca)}` : `Falta de ${formatarDinheiro(-diferenca)}`}
          </p>
        )}
        <Campo label="Observação" value={obs} maxLength={1000} onChange={(e) => setObs(e.target.value)} />
        <MensagemErro erro={fechar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={diferenca === null || fechar.isPending}>Fechar caixa</Botao>
        </div>
      </form>
    </Modal>
  );
}

function Historico() {
  const [aberto, setAberto] = useState<number | null>(null);
  const lista = useQuery({ queryKey: ['caixa', 'historico'], queryFn: () => api<Pagina<Caixa>>('/caixa?pageSize=50') });
  return (
    <section>
      <h2 className="mb-2 font-medium">Histórico de caixas</h2>
      <div className="overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Caixa', 'Operador', 'Ponto de venda', 'Abertura', 'Fechamento', 'Esperado', 'Contado', 'Diferença', ''].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {lista.data?.itens.map((c) => {
              const dif = c.valorContado !== null && c.valorEsperado !== null ? c.valorContado - c.valorEsperado : null;
              return (
                <tr key={c.id} className="border-t">
                  <td className="px-3 py-2">{c.id}</td>
                  <td className="px-3 py-2">{c.usuario.nome}</td>
                  <td className="px-3 py-2">{c.pontoVenda.nome}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{dataHora(c.abertoEm)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{c.status === 'ABERTO' ? <span className="text-sucesso">aberto</span> : dataHora(c.fechadoEm)}</td>
                  <td className="px-3 py-2">{c.valorEsperado !== null ? formatarDinheiro(c.valorEsperado) : ''}</td>
                  <td className="px-3 py-2">{c.valorContado !== null ? formatarDinheiro(c.valorContado) : ''}</td>
                  <td className={`px-3 py-2 ${dif ? 'text-aviso' : ''}`}>{dif !== null ? formatarDinheiro(dif) : ''}</td>
                  <td className="px-3 py-2 text-right">
                    <button type="button" className="text-suave hover:underline" onClick={() => setAberto(c.id)}>Detalhes</button>
                  </td>
                </tr>
              );
            })}
            {lista.data?.itens.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-6 text-center text-suave">Nenhum caixa.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {aberto && <DetalheCaixa id={aberto} aoFechar={() => setAberto(null)} />}
    </section>
  );
}

interface MovimentoDetalhe {
  id: number;
  tipo: TipoMovimentoCaixa;
  valor: number;
  descricao: string | null;
  criadoEm: string;
  formaPagamento: { nome: string } | null;
  pedido: { id: number; codigo: string } | null;
  usuario: { nome: string };
}

function DetalheCaixa({ id, aoFechar }: { id: number; aoFechar: () => void }) {
  const c = useQuery({ queryKey: ['caixa', id], queryFn: () => api<Caixa & { movimentos: MovimentoDetalhe[] }>(`/caixa/${id}`) });
  return (
    <Modal titulo={`Caixa ${id}`} aoFechar={aoFechar} larga>
      <MensagemErro erro={c.error} />
      {c.data && (
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-suave">
            {c.data.pontoVenda.nome} · {c.data.usuario.nome} · {dataHora(c.data.abertoEm)}
            {c.data.fechadoEm ? ` até ${dataHora(c.data.fechadoEm)}` : ' (aberto)'}
          </p>
          {c.data.observacao && <p>Observação: {c.data.observacao}</p>}
          <div className="max-h-96 overflow-y-auto rounded border">
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-realce text-suave">
                <tr>
                  {['Hora', 'Movimento', 'Forma', 'Pedido', 'Valor'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {c.data.movimentos.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="px-3 py-1.5 whitespace-nowrap">{dataHora(m.criadoEm)}</td>
                    <td className="px-3 py-1.5">
                      {TipoMovimentoCaixaRotulo[m.tipo]}
                      {m.descricao && <span className="text-suave"> · {m.descricao}</span>}
                    </td>
                    <td className="px-3 py-1.5">{m.formaPagamento?.nome}</td>
                    <td className="px-3 py-1.5">{m.pedido?.codigo}</td>
                    <td className={`px-3 py-1.5 text-right ${m.tipo === 'SANGRIA' || m.tipo === 'ESTORNO' ? 'text-perigo' : ''}`}>
                      {m.tipo === 'SANGRIA' || m.tipo === 'ESTORNO' ? '− ' : ''}
                      {formatarDinheiro(m.valor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
