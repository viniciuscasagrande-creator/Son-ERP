import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { formatarCpf, formatarDinheiro, rotuloClassificacao } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useSessao } from '../../lib/sessao';
import type { IngressoPedido, Pedido } from './tipos';

const dataHoraLonga = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Ingressos para impressora térmica (80 mm), um por página. Abre em janela própria,
 * registra a impressão (a partir da 2ª vira "reimpressão" no log) e chama a impressão do navegador.
 * O papel é sempre preto no branco, independente do tema da tela.
 */
export function ImprimirPedidoPage() {
  const s = useSessao();
  const { id } = useParams();
  const pedido = useQuery({ queryKey: ['pedido', Number(id)], queryFn: () => api<Pedido>(`/pedidos/${id}`), enabled: !!s });
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const registrado = useRef(false);

  useEffect(() => {
    const p = pedido.data;
    if (!p) return;
    const ingressos = p.itens.flatMap((i) => i.ingressos).filter((x) => x.status === 'VALIDO');
    Promise.all(ingressos.map(async (x) => [x.codigo, await QRCode.toString(x.qr, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })] as const))
      .then((lista) => setQrs(Object.fromEntries(lista)))
      .catch(() => setErro('Não consegui gerar o QR code'));
  }, [pedido.data]);

  const pronto = pedido.data && Object.keys(qrs).length > 0;
  useEffect(() => {
    if (!pronto || registrado.current) return;
    registrado.current = true;
    enviar(`/pedidos/${id}/impressao`, 'POST', {})
      .then(() => setTimeout(() => window.print(), 300))
      .catch((e: Error) => setErro(e.message));
  }, [pronto, id]);

  if (!s) return <Navigate to="/login" replace />;
  if (pedido.error || erro) return <p className="p-6 text-perigo">{erro || (pedido.error as Error).message}</p>;
  if (!pronto) return <p className="p-6 text-suave">Preparando ingressos...</p>;
  const p = pedido.data;

  return (
    <div className="papel-ingresso">
      <div className="nao-imprimir">
        <button type="button" onClick={() => window.print()}>Imprimir de novo</button>
        <button type="button" onClick={() => window.close()}>Fechar</button>
      </div>
      {p.itens.flatMap((item) =>
        item.ingressos
          .filter((x) => x.status === 'VALIDO')
          .map((x) => <Ingresso key={x.id} pedido={p} item={item} ingresso={x} qr={qrs[x.codigo]} />),
      )}
    </div>
  );
}

function Ingresso({ pedido: p, item, ingresso: x, qr }: { pedido: Pedido; item: Pedido['itens'][number]; ingresso: IngressoPedido; qr: string }) {
  const l = p.evento.local;
  const endereco = [l.rua && `${l.rua}${l.numero ? `, ${l.numero}` : ''}`, l.bairro, `${l.cidade}/${l.uf}`].filter(Boolean).join(' · ');
  return (
    <section className="ingresso">
      <p className="marca">DISK INGRESSOS</p>
      {x.impressoes > 0 && <p className="via">REIMPRESSÃO ({x.impressoes + 1}ª via)</p>}
      <h1>{p.evento.nome}</h1>
      <p className="forte">{dataHoraLonga(p.evento.dataShow)}</p>
      {p.evento.aberturaCasa && <p>Abertura da casa: {new Date(p.evento.aberturaCasa).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>}
      <p className="forte">{l.nome}</p>
      <p className="pequeno">{endereco}</p>
      <hr />
      <p className="area">{item.area.nome}</p>
      <p className="forte">{item.modalidade.nome}</p>
      {item.modalidade.tipo === 'MEIA' && <p className="pequeno">Meia-entrada: apresente o documento na entrada.</p>}
      {x.nomeTitular && (
        <p>
          Titular: <strong>{x.nomeTitular}</strong>
          {x.cpfTitular ? ` · CPF ${formatarCpf(x.cpfTitular)}` : ''}
        </p>
      )}
      <table>
        <tbody>
          <tr><td>Ingresso</td><td>{formatarDinheiro(item.taxaPorDentro ? item.valorUnitario - item.taxaUnitaria : item.valorUnitario)}</td></tr>
          {item.taxaUnitaria > 0 && <tr><td>Taxa de conveniência{item.taxaPorDentro ? ' (inclusa)' : ''}</td><td>{formatarDinheiro(item.taxaUnitaria)}</td></tr>}
          <tr className="forte"><td>Total</td><td>{formatarDinheiro(item.totalUnitario)}</td></tr>
        </tbody>
      </table>
      <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
      <p className="codigo">{x.codigo}</p>
      <hr />
      <p className="pequeno">
        Pedido {p.codigo} · {p.pontoVenda.nome}
        {p.vendedor ? ` · ${p.vendedor.nome}` : ''}
        <br />
        Vendido em {new Date(p.pagoEm ?? p.criadoEm).toLocaleString('pt-BR')} · {rotuloClassificacao(p.evento.classificacaoEtaria)}
        <br />
        Ingresso válido para uma única entrada. Não aceite cópias.
      </p>
    </section>
  );
}
