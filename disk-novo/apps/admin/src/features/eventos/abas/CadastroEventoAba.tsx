import { useState } from 'react';
import {
  ClassificacoesEtarias,
  erroPercentualModalidade,
  FormaVenda,
  FormaVendaRotulo,
  PercentualFixoModalidade,
  rotuloClassificacao,
  StatusEvento,
  StatusEventoRotulo,
  TipoModalidade,
  TipoModalidadeRotulo,
  TipoPontoVendaRotulo,
} from '@disk/shared';
import { deInputDataHora, paraInputDataHora } from '../../../lib/datas';
import { Botao, Campo, Selecao } from '../../../components/ui';
import { useCadastro } from '../useCadastro';
import type { EventoModalidade } from '../tipos';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Marcar, Secao, ouNulo, useSalvarEvento } from './comum';
import { ListaComDataLimite, type Selecionados } from './ListaComDataLimite';

export function CadastroEventoAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const locais = useCadastro('/locais');
  const grupos = useCadastro('/grupos-eventos');
  const pontos = useCadastro('/pontos-venda');
  const modelos = useCadastro('/modalidades');

  const [f, setF] = useState({
    nome: e.nome,
    status: e.status as string,
    localId: String(e.localId),
    grupoId: e.grupoId ? String(e.grupoId) : '',
    formaVenda: e.formaVenda as string,
    dataShow: paraInputDataHora(e.dataShow),
    aberturaCasa: paraInputDataHora(e.aberturaCasa),
    inicioVenda: paraInputDataHora(e.inicioVenda),
    fimVenda: paraInputDataHora(e.fimVenda),
    maxPorPedido: e.maxPorPedido?.toString() ?? '',
    maxPorCpf: e.maxPorCpf?.toString() ?? '',
    classificacaoEtaria: String(e.classificacaoEtaria),
    impressaoPeloSistema: e.impressaoPeloSistema,
    layoutImpressao: e.layoutImpressao ?? '',
  });
  const [modalidades, setModalidades] = useState<EventoModalidade[]>(e.modalidades);
  const [pontosSel, setPontosSel] = useState(new Set(e.pontosVenda.map((p) => p.pontoVenda.id)));
  const [formas, setFormas] = useState<Selecionados>(
    new Map(e.formasPagamento.map((x) => [x.formaPagamento.id, paraInputDataHora(x.dataLimite)])),
  );

  const muda = (campo: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [campo]: ev.target.value });
  const ro = !podeEditar;

  // Locais/pontos inativos já ligados ao evento continuam aparecendo.
  const opcoesLocal = [...(locais.data ?? [])];
  if (!opcoesLocal.some((l) => l.id === e.localId)) opcoesLocal.push({ id: e.local.id, nome: e.local.nome, ativo: false });
  const opcoesPontos = [...(pontos.data ?? [])];
  e.pontosVenda.forEach(({ pontoVenda: p }) => {
    if (!opcoesPontos.some((x) => x.id === p.id)) opcoesPontos.push({ ...p, ativo: false });
  });

  const erroModalidade = modalidades.map((m) => (m.nome.trim() ? erroPercentualModalidade(m.tipo, m.percentualPreco) : 'Informe o nome')).find(Boolean);

  const enviar = () =>
    salvar.mutate({
      ...f,
      localId: Number(f.localId),
      grupoId: f.grupoId || null,
      dataShow: deInputDataHora(f.dataShow),
      aberturaCasa: deInputDataHora(f.aberturaCasa),
      inicioVenda: deInputDataHora(f.inicioVenda),
      fimVenda: deInputDataHora(f.fimVenda),
      maxPorPedido: f.maxPorPedido || null,
      maxPorCpf: f.maxPorCpf || null,
      classificacaoEtaria: Number(f.classificacaoEtaria),
      layoutImpressao: ouNulo(f.layoutImpressao),
      modalidades,
      pontosVenda: [...pontosSel],
      formasPagamento: [...formas].map(([id, data]) => ({ id, dataLimite: deInputDataHora(data) })),
    });

  return (
    <form className="flex flex-col gap-4" onSubmit={(ev) => { ev.preventDefault(); enviar(); }}>
      <Secao titulo="Dados do evento">
        <fieldset disabled={ro} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="md:col-span-2"><Campo label="Nome *" value={f.nome} onChange={muda('nome')} /></div>
          <Selecao label="Status" value={f.status} onChange={muda('status')}>
            {Object.values(StatusEvento).map((s) => <option key={s} value={s}>{StatusEventoRotulo[s]}</option>)}
          </Selecao>
          <Selecao label="Grupo" value={f.grupoId} onChange={muda('grupoId')}>
            <option value="">Nenhum</option>
            {grupos.data?.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
          </Selecao>
          <div className="md:col-span-2">
            <Selecao label="Local *" value={f.localId} onChange={muda('localId')}>
              {opcoesLocal.map((l) => <option key={l.id} value={l.id}>{l.nome}{l.ativo ? '' : ' (inativo)'}</option>)}
            </Selecao>
          </div>
          <Selecao label="Forma de venda" value={f.formaVenda} onChange={muda('formaVenda')}>
            {Object.values(FormaVenda).map((v) => <option key={v} value={v}>{FormaVendaRotulo[v]}</option>)}
          </Selecao>
          <Selecao label="Classificação etária" value={f.classificacaoEtaria} onChange={muda('classificacaoEtaria')}>
            {ClassificacoesEtarias.map((c) => <option key={c} value={c}>{rotuloClassificacao(c)}</option>)}
          </Selecao>
          <Campo label="Previsão do show *" type="datetime-local" value={f.dataShow} onChange={muda('dataShow')} />
          <Campo label="Abertura da casa" type="datetime-local" value={f.aberturaCasa} onChange={muda('aberturaCasa')} />
          <Campo label="Início das vendas" type="datetime-local" value={f.inicioVenda} onChange={muda('inicioVenda')} />
          <Campo label="Fim das vendas" type="datetime-local" value={f.fimVenda} onChange={muda('fimVenda')} />
          <Campo label="Máximo de ingressos por pedido" type="number" min={1} value={f.maxPorPedido} onChange={muda('maxPorPedido')} />
          <Campo label="Máximo de ingressos por CPF" type="number" min={1} value={f.maxPorCpf} onChange={muda('maxPorCpf')} />
          <Campo label="Layout de impressão" value={f.layoutImpressao} onChange={muda('layoutImpressao')} placeholder="Ex.: Bematech" />
          <div className="flex items-end pb-1.5">
            <Marcar rotulo="Impressão pelo sistema" marcado={f.impressaoPeloSistema} aoMudar={(v) => setF({ ...f, impressaoPeloSistema: v })} desabilitado={ro} />
          </div>
        </fieldset>
        <p className="mt-2 text-xs text-suave">
          Total e livres de ingressos vêm da estrutura de áreas (fase 5). Para colocar à venda é preciso ter início das vendas,
          uma modalidade habilitada, um ponto de venda, uma forma de pagamento e um modo de entrega (aba Site).
        </p>
      </Secao>

      <Secao titulo="Modalidades" dica="Copiadas do catálogo ao criar o evento. O preço de cada modalidade por área é definido na Estrutura (fase 5).">
        <TabelaModalidades
          modalidades={modalidades}
          aoMudar={setModalidades}
          ro={ro}
          modelos={(modelos.data ?? []) as unknown as (EventoModalidade & { id: number })[]}
        />
      </Secao>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Secao titulo="Pontos de venda" dica="Onde este evento pode ser vendido.">
          {opcoesPontos.map((p) => (
            <Marcar
              key={p.id}
              rotulo={<>{p.nome} <span className="text-xs text-suave">· {TipoPontoVendaRotulo[p.tipo as keyof typeof TipoPontoVendaRotulo]}{p.ativo ? '' : ' · inativo'}</span></>}
              marcado={pontosSel.has(p.id)}
              desabilitado={ro}
              aoMudar={(v) => {
                const n = new Set(pontosSel);
                if (v) n.add(p.id);
                else n.delete(p.id);
                setPontosSel(n);
              }}
            />
          ))}
        </Secao>
        <Secao titulo="Formas de pagamento" dica="Data limite opcional: depois dela a forma deixa de ser aceita neste evento.">
          <ListaComDataLimite
            rota="/formas-pagamento"
            ligados={e.formasPagamento.map((x) => x.formaPagamento)}
            selecionados={formas}
            aoMudar={setFormas}
            ro={ro}
          />
        </Secao>
      </div>

      <BarraSalvar
        podeEditar={podeEditar}
        salvando={salvar.isPending}
        salvo={salvar.salvo}
        erro={salvar.error ?? (erroModalidade ? new Error(erroModalidade) : null)}
        desabilitado={!!erroModalidade || f.nome.trim().length < 3 || !f.dataShow}
      />
    </form>
  );
}

function TabelaModalidades({
  modalidades,
  aoMudar,
  ro,
  modelos,
}: {
  modalidades: EventoModalidade[];
  aoMudar: (m: EventoModalidade[]) => void;
  ro: boolean;
  modelos: (EventoModalidade & { id: number })[];
}) {
  const [adicionar, setAdicionar] = useState('');
  const muda = (i: number, parcial: Partial<EventoModalidade>) => {
    const n = [...modalidades];
    n[i] = { ...n[i], ...parcial };
    // Ao trocar o tipo, aplica o percentual que a regra exige.
    if (parcial.tipo && PercentualFixoModalidade[parcial.tipo] !== undefined) n[i].percentualPreco = PercentualFixoModalidade[parcial.tipo]!;
    aoMudar(n);
  };
  const disponiveis = modelos.filter((m) => !modalidades.some((x) => x.nome.toLowerCase() === m.nome.toLowerCase()));
  const novaVazia = (): EventoModalidade => ({
    nome: '', tipo: 'PROMOCIONAL', percentualPreco: 50, percentualMaximo: null, taxaPorDentro: false, habilitada: true, ordem: modalidades.length + 1,
  });

  const entrada = 'w-full rounded border px-2 py-1 disabled:bg-realce';
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-suave">
            <tr>
              {['Habilitada', 'Nome', 'Tipo', '% do preço', 'Cota máx. (%)', 'Taxa por dentro', ''].map((h) => (
                <th key={h} className="px-2 py-1.5 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modalidades.map((m, i) => (
              <tr key={m.id ?? `nova-${i}`} className={`border-t ${m.habilitada ? '' : 'text-fraco'}`}>
                <td className="px-2 py-1.5"><input type="checkbox" checked={m.habilitada} disabled={ro} onChange={(e) => muda(i, { habilitada: e.target.checked })} /></td>
                <td className="px-2 py-1.5"><input className={entrada} value={m.nome} disabled={ro} onChange={(e) => muda(i, { nome: e.target.value })} /></td>
                <td className="px-2 py-1.5">
                  <select className={entrada} value={m.tipo} disabled={ro} onChange={(e) => muda(i, { tipo: e.target.value as TipoModalidade })}>
                    {Object.values(TipoModalidade).map((t) => <option key={t} value={t}>{TipoModalidadeRotulo[t]}</option>)}
                  </select>
                </td>
                <td className="w-28 px-2 py-1.5">
                  <input
                    className={entrada}
                    type="number"
                    min={0}
                    max={100}
                    value={m.percentualPreco}
                    disabled={ro || PercentualFixoModalidade[m.tipo] !== undefined}
                    onChange={(e) => muda(i, { percentualPreco: Number(e.target.value) })}
                  />
                </td>
                <td className="w-28 px-2 py-1.5">
                  <input
                    className={entrada}
                    type="number"
                    min={1}
                    max={100}
                    value={m.percentualMaximo ?? ''}
                    placeholder="Sem limite"
                    disabled={ro}
                    onChange={(e) => muda(i, { percentualMaximo: e.target.value ? Number(e.target.value) : null })}
                  />
                </td>
                <td className="px-2 py-1.5"><input type="checkbox" checked={m.taxaPorDentro} disabled={ro} onChange={(e) => muda(i, { taxaPorDentro: e.target.checked })} /></td>
                <td className="px-2 py-1.5 text-right">
                  {!ro && (
                    <button type="button" className="text-xs text-suave hover:text-perigo" onClick={() => aoMudar(modalidades.filter((_, j) => j !== i))}>
                      Remover
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!ro && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <div className="w-64">
            <Selecao label="Adicionar do catálogo" value={adicionar} onChange={(e) => setAdicionar(e.target.value)}>
              <option value="">Selecione...</option>
              {disponiveis.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </Selecao>
          </div>
          <Botao
            type="button"
            variante="secundario"
            disabled={!adicionar}
            onClick={() => {
              const m = modelos.find((x) => x.id === Number(adicionar));
              if (!m) return;
              aoMudar([...modalidades, {
                modalidadeModeloId: m.id, nome: m.nome, tipo: m.tipo, percentualPreco: m.percentualPreco,
                percentualMaximo: m.percentualMaximo, taxaPorDentro: false, habilitada: true, ordem: modalidades.length + 1,
              }]);
              setAdicionar('');
            }}
          >
            Adicionar
          </Botao>
          <Botao type="button" variante="secundario" onClick={() => aoMudar([...modalidades, novaVazia()])}>Modalidade só deste evento</Botao>
        </div>
      )}
    </div>
  );
}
