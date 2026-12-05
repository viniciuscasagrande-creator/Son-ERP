import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ResultadoLeituraRotulo, StatusIngressoRotulo, TipoIngressoRotulo, type TipoIngresso } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useSessao, useTemPermissao } from '../../lib/sessao';
import { Botao, dataHora, MensagemErro, Modal } from '../../components/ui';
import { StatusPedidoSelo } from '../vendas/StatusPedidoSelo';
import type { ConsultaIngresso } from './tipos';

/** Consulta de um ingresso pelo código (ou lendo o QR com o leitor): situação, pedido e leituras na portaria. */
export function ConsultaIngressoAba() {
  const [texto, setTexto] = useState('');
  const [codigo, setCodigo] = useState('');
  const [desfazer, setDesfazer] = useState(false);
  const tem = useTemPermissao();
  const interno = useSessao()?.usuario.tipo !== 'PRODUTOR';
  const q = useQuery({
    queryKey: ['consulta-ingresso', codigo],
    enabled: !!codigo,
    retry: false,
    queryFn: () => api<ConsultaIngresso>(`/ticket/consulta?codigo=${encodeURIComponent(codigo)}`),
  });
  const x = q.data;
  const rotaPedido = x && (x.pedido.tipo === 'VENDA' ? `/vendas/${x.pedido.id}` : `/ticket/lotes/${x.pedido.id}`);

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setCodigo(texto.trim());
        }}
      >
        <input
          autoFocus
          className="flex-1 rounded border bg-superficie px-3 py-2 font-mono"
          placeholder="Código do ingresso ou leia o QR"
          aria-label="Código do ingresso"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <Botao disabled={!texto.trim()}>Consultar</Botao>
      </form>
      <MensagemErro erro={q.error} />

      {x && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="rounded border bg-superficie p-4 text-sm">
              <p className="text-xs font-medium tracking-wide text-suave uppercase">Ingresso</p>
              <p className="mt-1 font-mono text-lg">{x.codigo}</p>
              <p className={`text-base font-semibold ${x.status === 'CANCELADO' ? 'text-perigo' : x.status === 'UTILIZADO' ? 'text-aviso' : 'text-sucesso'}`}>
                {StatusIngressoRotulo[x.status]}
              </p>
              {x.validadoEm && <p className="text-suave">Entrou em {dataHora(x.validadoEm)} · {x.validadoPor ?? '-'}</p>}
              <p className="mt-2">{TipoIngressoRotulo[x.tipo as TipoIngresso]} · {x.impressoes} impressão(ões)</p>
            </div>
            <div className="rounded border bg-superficie p-4 text-sm">
              <p className="text-xs font-medium tracking-wide text-suave uppercase">Evento e área</p>
              <p className="mt-1 font-medium">{x.evento.nome}</p>
              <p className="text-suave">{dataHora(x.evento.dataShow)}</p>
              <p className="mt-2">
                {x.area.nome} · {x.modalidade}
                {x.meia && <span className="ml-2 text-aviso">pede documento</span>}
              </p>
              {x.titular && <p>Titular: {x.titular}</p>}
            </div>
            <div className="rounded border bg-superficie p-4 text-sm">
              <p className="text-xs font-medium tracking-wide text-suave uppercase">Pedido</p>
              <p className="mt-1">
                {tem(x.pedido.tipo === 'VENDA' ? 'vendas.ver' : ['ticket.cortesia', 'ticket.promotor', 'vendas.ver']) ? (
                  <Link to={rotaPedido!} className="font-mono hover:underline">{x.pedido.codigo}</Link>
                ) : (
                  <span className="font-mono">{x.pedido.codigo}</span>
                )}
                {' · '}
                <StatusPedidoSelo status={x.pedido.status} tipo={x.pedido.tipo} />
              </p>
              {x.pedido.cliente && <p>{x.pedido.cliente.nome}</p>}
              {x.pedido.destinatario && <p>{x.pedido.tipo === 'PROMOTOR' ? 'Promotor' : 'Para'}: {x.pedido.destinatario}</p>}
            </div>
          </div>

          {x.status === 'UTILIZADO' && interno && tem('ticket.validar') && (
            <div>
              <Botao variante="secundario" onClick={() => setDesfazer(true)}>Desfazer entrada</Botao>
              <span className="ml-3 text-xs text-suave">Use quando a portaria registrou a entrada por engano. Fica no log.</span>
            </div>
          )}

          <div>
            <h2 className="mb-2 font-semibold">Leituras na portaria</h2>
            <div className="overflow-x-auto rounded border bg-superficie">
              <table className="w-full text-left text-sm">
                <thead className="bg-realce text-suave">
                  <tr>{['Quando', 'Resultado', 'Quem', ''].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {x.leituras.map((l) => (
                    <tr key={l.id} className="border-t">
                      <td className="px-3 py-2">{dataHora(l.lidoEm)}</td>
                      <td className={`px-3 py-2 ${l.resultado === 'LIBERADO' ? 'text-sucesso' : 'text-perigo'}`}>{ResultadoLeituraRotulo[l.resultado]}</td>
                      <td className="px-3 py-2">{l.usuario.nome}</td>
                      <td className="px-3 py-2 text-suave">{l.offline ? 'sem internet (sincronizada depois)' : ''}</td>
                    </tr>
                  ))}
                  {x.leituras.length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-suave">Nunca foi lido na portaria.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      {desfazer && x && <DesfazerEntrada ingressoId={x.id} codigo={x.codigo} chave={codigo} aoFechar={() => setDesfazer(false)} />}
    </div>
  );
}

function DesfazerEntrada({ ingressoId, codigo, chave, aoFechar }: { ingressoId: number; codigo: string; chave: string; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [motivo, setMotivo] = useState('');
  const m = useMutation({
    mutationFn: () => enviar<ConsultaIngresso>(`/ticket/ingressos/${ingressoId}/desfazer-entrada`, 'POST', { motivo }),
    onSuccess: (novo) => {
      qc.setQueryData(['consulta-ingresso', chave], novo);
      aoFechar();
    },
  });
  return (
    <Modal titulo={`Desfazer entrada do ingresso ${codigo}`} aoFechar={aoFechar}>
      <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <p className="text-sm">O ingresso volta a valer e pode entrar de novo.</p>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Motivo *</span>
          <textarea className="min-h-20 rounded border bg-superficie px-3 py-2" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} />
        </label>
        <MensagemErro erro={m.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Voltar</Botao>
          <Botao disabled={motivo.trim().length < 5 || m.isPending}>Desfazer entrada</Botao>
        </div>
      </form>
    </Modal>
  );
}
