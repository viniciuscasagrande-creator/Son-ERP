import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { formatarCnpj, formatarCpf, formatarDinheiro, formatarPercentual } from '@disk/shared';
import { api } from '../../lib/api';
import { useSessao } from '../../lib/sessao';
import { dataHora } from '../../components/ui';
import { dataSimples, type RespostaBordero } from './tipos';

/**
 * Borderô em A4 para assinar com o produtor. Papel sempre preto no branco (.papel-bordero), como o ingresso.
 * Formato padrão inicial: ajustar quando chegar o modelo impresso do Sige.
 */
export function ImprimirBorderoPage() {
  const s = useSessao();
  const id = Number(useParams().id);
  const consulta = useQuery({ queryKey: ['bordero', id], queryFn: () => api<RespostaBordero>(`/financeiro/eventos/${id}/bordero`), enabled: !!s });
  if (!s) return <Navigate to="/login" replace />;
  if (consulta.error) return <div className="papel-bordero p-4">{(consulta.error as Error).message}</div>;
  const r = consulta.data;
  if (!r) return <div className="papel-bordero p-4">Carregando...</div>;
  const b = r.bordero;
  const t = b.totais;
  const c = b.config;
  const principal = r.evento.produtores.find((p) => p.principal) ?? r.evento.produtores[0];
  const linha = (rotulo: string, valor: number, forte = false) => (
    <tr className={forte ? 'forte' : ''}>
      <td>{rotulo}</td>
      <td className="num">{formatarDinheiro(valor)}</td>
    </tr>
  );

  return (
    <div className="papel-bordero">
      <div className="nao-imprimir">
        <button type="button" onClick={() => window.print()}>Imprimir</button>
        <button type="button" onClick={() => window.close()}>Fechar</button>
      </div>
      <div className="folha">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div className="pequeno" style={{ letterSpacing: 2, fontWeight: 700 }}>DISK INGRESSOS · BORDERÔ</div>
            <h1>{r.evento.nome}</h1>
            <div>
              {dataHora(r.evento.dataShow)} · {r.evento.local.nome}, {r.evento.local.cidade}/{r.evento.local.uf} · evento #{r.evento.id}
            </div>
            {principal && (
              <div>
                Produtor: {principal.razaoSocial}
                {principal.documento && ` · ${principal.documento.length === 14 ? formatarCnpj(principal.documento) : formatarCpf(principal.documento)}`}
              </div>
            )}
          </div>
          <div className="pequeno" style={{ textAlign: 'right' }}>
            {r.fechamento ? (
              <>
                <strong>FECHADO</strong> em {dataHora(r.fechamento.fechadoEm)}
                <br />
                por {r.fechamento.fechadoPor}
              </>
            ) : (
              <>
                <strong>PRÉVIA (borderô aberto)</strong>
                <br />
                gerado em {dataHora(b.geradoEm)}
              </>
            )}
          </div>
        </div>

        <h2>Vendas por área e modalidade</h2>
        <table>
          <thead>
            <tr><th>Área</th><th>Modalidade</th><th className="num">Valor</th><th className="num">Qtd.</th><th className="num">Total</th></tr>
          </thead>
          <tbody>
            {b.porArea.map((l, i) => (
              <tr key={i}><td>{l.area}</td><td>{l.modalidade}</td><td className="num">{formatarDinheiro(l.valorUnitario)}</td><td className="num">{l.quantidade}</td><td className="num">{formatarDinheiro(l.total)}</td></tr>
            ))}
            <tr className="forte"><td colSpan={3}>Total</td><td className="num">{t.quantidade}</td><td className="num">{formatarDinheiro(t.ingressos)}</td></tr>
          </tbody>
        </table>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8mm' }}>
          <div>
            <h2>Por forma de pagamento</h2>
            <table>
              <tbody>
                {b.porFormaPagamento.map((f) => (
                  <tr key={f.forma}><td>{f.forma}</td><td className="num">{f.pagamentos}</td><td className="num">{formatarDinheiro(f.valor)}</td></tr>
                ))}
                <tr className="forte"><td>Total recebido</td><td /><td className="num">{formatarDinheiro(b.recebido)}</td></tr>
              </tbody>
            </table>
          </div>
          <div>
            <h2>Por ponto de venda</h2>
            <table>
              <tbody>
                {b.porPontoVenda.map((p) => (
                  <tr key={p.pontoVenda}><td>{p.pontoVenda}</td><td className="num">{p.quantidade}</td><td className="num">{formatarDinheiro(p.ingressos)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8mm' }}>
          <div>
            <h2>Demonstrativo do repasse</h2>
            <table>
              <tbody>
                {linha(`Ingressos (${t.quantidade})`, t.ingressos)}
                {t.descontos > 0 && linha('(−) Descontos', -t.descontos)}
                {linha('= Líquido dos ingressos', t.liquidoIngressos, true)}
                {linha('(−) Comissão', -t.comissao)}
                {linha(`(−) Impostos (ISS ${formatarPercentual(c.issPercentual)})`, -t.impostos)}
                {linha('(−) Custo dos pagamentos', -t.custosPagamento)}
                {linha('(−) Despesas', -t.despesas)}
                {linha('= Repasse ao produtor', t.repasse, true)}
                {linha('(−) Já repassado', -r.repassado)}
                {linha('= Saldo', r.saldo, true)}
              </tbody>
            </table>
            <p className="pequeno">
              Custo dos pagamentos: crédito {formatarPercentual(c.taxaCredito)}, débito {formatarPercentual(c.taxaDebito)}, PIX {formatarPercentual(c.taxaPix)}, sobre a parte do
              produtor. Taxas de conveniência ({formatarDinheiro(t.taxasConveniencia)}) não entram no repasse.
            </p>
          </div>
          <div>
            <h2>Outros</h2>
            <table>
              <tbody>
                <tr><td>Lotação</td><td className="num">{b.lotacao.ocupados} / {b.lotacao.capacidade}</td></tr>
                <tr><td>Cortesias</td><td className="num">{b.cortesias.quantidade}</td></tr>
                {b.cortesias.porArea.map((x) => <tr key={x.area}><td className="pequeno">· {x.area}</td><td className="num pequeno">{x.quantidade}</td></tr>)}
                <tr><td>Tickets de promotor acertados</td><td className="num">{b.promotorAcertado.quantidade}</td></tr>
                <tr><td>Tickets de promotor em aberto</td><td className="num">{b.promotorEmAberto.quantidade}</td></tr>
                <tr><td>Vendas canceladas</td><td className="num">{b.cancelados.pedidos}</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        {b.despesas.length > 0 && (
          <>
            <h2>Despesas</h2>
            <table>
              <tbody>
                {b.despesas.map((d, i) => (
                  <tr key={i}><td>{dataSimples(d.data)}</td><td>{d.descricao}</td><td>{d.categoria}</td><td className="num">{formatarDinheiro(d.valor)}</td></tr>
                ))}
                <tr className="forte"><td colSpan={3}>Total</td><td className="num">{formatarDinheiro(t.despesas)}</td></tr>
              </tbody>
            </table>
          </>
        )}

        {(c.observacoes || r.evento.avisoBordero) && (
          <>
            <h2>Observações</h2>
            {c.observacoes && <p>{c.observacoes}</p>}
            {r.evento.avisoBordero && <p>{r.evento.avisoBordero}</p>}
          </>
        )}

        <div className="assinaturas">
          <div>Disk Ingressos</div>
          <div>{principal?.razaoSocial ?? 'Produtor'}</div>
        </div>
      </div>
    </div>
  );
}
