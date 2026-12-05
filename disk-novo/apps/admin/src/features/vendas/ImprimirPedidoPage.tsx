import { useEffect, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { formatarCpf, formatarDinheiro, rotuloClassificacao } from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useSessao } from '../../lib/sessao';
import type { IngressoPedido, Pedido } from './tipos';

const dataHoraLonga = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/**
 * Ingressos para impressora térmica (80 mm), um por página. Abre em janela própria
 * (`/imprimir/pedido/:id` ou, em lote, `/imprimir/pedidos?ids=1,2,3`), registra a impressão
 * (a partir da 2ª vira "reimpressão" no log) e chama a impressão do navegador.
 * O papel é sempre preto no branco, independente do tema da tela. Só pedidos pagos saem.
 */
/** Pagos, ou tickets de promotor ainda com ele (consignados). */
const valendo = (p: Pedido) => p.status === 'PAGO' || (p.tipo === 'PROMOTOR' && p.status === 'AGUARDANDO_PAGAMENTO');

export function ImprimirPedidoPage() {
  const s = useSessao();
  const { id } = useParams();
  const [busca] = useSearchParams();
  const ids = id ?? busca.get('ids') ?? '';
  const pedidos = useQuery({ queryKey: ['pedidos-lote', ids], queryFn: () => api<Pedido[]>(`/pedidos/lote?ids=${ids}`), enabled: !!s && !!ids });
  const [qrs, setQrs] = useState<Record<string, string> | null>(null);
  const [erro, setErro] = useState('');
  const registrado = useRef(false);
  const pagos = (pedidos.data ?? []).filter((p) => valendo(p) && p.itens.some((i) => i.ingressos.some((x) => x.status === 'VALIDO')));

  useEffect(() => {
    if (!pedidos.data) return;
    const ingressos = pedidos.data.filter(valendo).flatMap((p) => p.itens.flatMap((i) => i.ingressos)).filter((x) => x.status === 'VALIDO');
    Promise.all(ingressos.map(async (x) => [x.codigo, await QRCode.toString(x.qr, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })] as const))
      .then((lista) => setQrs(Object.fromEntries(lista)))
      .catch(() => setErro('Não consegui gerar o QR code'));
  }, [pedidos.data]);

  const total = qrs ? Object.keys(qrs).length : 0;
  useEffect(() => {
    if (!total || registrado.current) return;
    registrado.current = true;
    enviar('/pedidos/impressao-lote', 'POST', { pedidos: pagos.map((p) => p.id) })
      .then(() => setTimeout(() => window.print(), 300))
      .catch((e: Error) => setErro(e.message));
  }, [total, pagos]);

  if (!s) return <Navigate to="/login" replace />;
  if (pedidos.error || erro) return <p className="p-6 text-perigo">{erro || (pedidos.error as Error).message}</p>;
  if (!qrs) return <p className="p-6 text-suave">Preparando ingressos...</p>;
  if (!total) return <p className="p-6 text-suave">Nenhum ingresso válido para imprimir (só pedidos pagos têm ingressos).</p>;

  return (
    <div className="papel-ingresso">
      <div className="nao-imprimir">
        <button type="button" onClick={() => window.print()}>Imprimir de novo</button>
        <button type="button" onClick={() => window.close()}>Fechar</button>
        <span>{total} ingresso(s){pagos.length > 1 ? ` de ${pagos.length} pedidos` : ''}</span>
      </div>
      {pagos.flatMap((p) =>
        p.itens.flatMap((item) =>
          item.ingressos
            .filter((x) => x.status === 'VALIDO')
            .map((x) => <Ingresso key={x.id} pedido={p} item={item} ingresso={x} qr={qrs[x.codigo]} />),
        ),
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
      {p.tipo === 'CORTESIA' ? (
        <p className="area">CORTESIA</p>
      ) : (
      <table>
        <tbody>
          <tr><td>Ingresso</td><td>{formatarDinheiro(item.taxaPorDentro ? item.valorUnitario - item.taxaUnitaria : item.valorUnitario)}</td></tr>
          {item.taxaUnitaria > 0 && <tr><td>Taxa de conveniência{item.taxaPorDentro ? ' (inclusa)' : ''}</td><td>{formatarDinheiro(item.taxaUnitaria)}</td></tr>}
          <tr className="forte"><td>Total</td><td>{formatarDinheiro(item.totalUnitario)}</td></tr>
        </tbody>
      </table>
      )}
      <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
      <p className="codigo">{x.codigo}</p>
      <hr />
      <p className="pequeno">
        Pedido {p.codigo} · {p.pontoVenda.nome}
        {p.vendedor ? ` · ${p.vendedor.nome}` : ''}
        <br />
        {p.tipo === 'VENDA' ? 'Vendido' : 'Emitido'} em {new Date(p.pagoEm ?? p.criadoEm).toLocaleString('pt-BR')} · {rotuloClassificacao(p.evento.classificacaoEtaria)}
        <br />
        Ingresso válido para uma única entrada. Não aceite cópias.
      </p>
    </section>
  );
}
