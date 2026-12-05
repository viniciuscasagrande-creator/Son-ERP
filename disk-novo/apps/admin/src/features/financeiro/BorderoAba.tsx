import type { ReactNode } from 'react';
import { formatarDinheiro, formatarPercentual } from '@disk/shared';
import type { RespostaBordero } from './tipos';

/** Demonstrativo do repasse e os quadros de vendas (área/modalidade, pagamento, ponto de venda, cortesias). */
export function BorderoAba({ r }: { r: RespostaBordero }) {
  const b = r.bordero;
  const t = b.totais;
  const cfg = b.config;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Quadro titulo="Demonstrativo do repasse">
        <table className="w-full text-sm">
          <tbody>
            <Linha rotulo={`Ingressos (${t.quantidade})`} valor={t.ingressos} />
            {t.descontos > 0 && <Linha rotulo="(−) Descontos" valor={-t.descontos} />}
            <Linha rotulo="= Líquido dos ingressos" valor={t.liquidoIngressos} forte />
            <Linha rotulo="(−) Comissão" valor={-t.comissao} />
            <Linha rotulo={`(−) Impostos (ISS ${formatarPercentual(cfg.issPercentual)})`} valor={-t.impostos} />
            <Linha
              rotulo="(−) Custo dos pagamentos"
              detalhe={`crédito ${formatarPercentual(cfg.taxaCredito)} · débito ${formatarPercentual(cfg.taxaDebito)} · PIX ${formatarPercentual(cfg.taxaPix)}`}
              valor={-t.custosPagamento}
            />
            <Linha rotulo="(−) Despesas" valor={-t.despesas} />
            <Linha rotulo="= Repasse ao produtor" valor={t.repasse} forte destaque />
          </tbody>
        </table>
        <p className="mt-3 text-xs text-suave">
          Taxas de conveniência ({formatarDinheiro(t.taxasConveniencia)}) não entram no repasse. Total recebido dos clientes: {formatarDinheiro(b.recebido)}.
        </p>
        {cfg.observacoes && <p className="mt-2 text-xs text-suave">Obs.: {cfg.observacoes}</p>}
      </Quadro>

      <Quadro titulo="Situação">
        <table className="w-full text-sm">
          <tbody>
            <Info rotulo="Lotação" valor={`${b.lotacao.ocupados} de ${b.lotacao.capacidade}${b.lotacao.capacidade ? ` (${Math.round((b.lotacao.ocupados / b.lotacao.capacidade) * 100)}%)` : ''}`} />
            <Info rotulo="Cortesias" valor={String(b.cortesias.quantidade)} />
            <Info rotulo="Tickets de promotor acertados" valor={`${b.promotorAcertado.quantidade} · ${formatarDinheiro(b.promotorAcertado.valor)}`} />
            <Info
              rotulo="Tickets de promotor em aberto"
              valor={b.promotorEmAberto.lotes ? `${b.promotorEmAberto.lotes} lote(s) · ${b.promotorEmAberto.quantidade} · ${formatarDinheiro(b.promotorEmAberto.valor)}` : 'Nenhum'}
              aviso={b.promotorEmAberto.lotes > 0}
            />
            <Info rotulo="Vendas canceladas" valor={b.cancelados.pedidos ? `${b.cancelados.pedidos} pedido(s) · ${b.cancelados.quantidade} · ${formatarDinheiro(b.cancelados.valor)}` : 'Nenhuma'} />
          </tbody>
        </table>
        {r.evento.avisoBordero && <p className="mt-3 rounded bg-realce px-3 py-2 text-xs">{r.evento.avisoBordero}</p>}
      </Quadro>

      <Quadro titulo="Vendas por área e modalidade" largo>
        <Tabela
          colunas={['Área', 'Modalidade', 'Valor', 'Qtd.', 'Total']}
          direita={[2, 3, 4]}
          linhas={b.porArea.map((l) => [l.area, l.modalidade, formatarDinheiro(l.valorUnitario), l.quantidade, formatarDinheiro(l.total)])}
          rodape={['Total', '', '', t.quantidade, formatarDinheiro(t.ingressos)]}
        />
      </Quadro>

      <Quadro titulo="Por forma de pagamento">
        <Tabela
          colunas={['Forma', 'Pagamentos', 'Recebido']}
          direita={[1, 2]}
          linhas={b.porFormaPagamento.map((f) => [f.forma, f.pagamentos, formatarDinheiro(f.valor)])}
          rodape={['Total', b.porFormaPagamento.reduce((s, f) => s + f.pagamentos, 0), formatarDinheiro(b.recebido)]}
        />
      </Quadro>

      <Quadro titulo="Por ponto de venda">
        <Tabela
          colunas={['Ponto de venda', 'Qtd.', 'Ingressos', 'Conveniência']}
          direita={[1, 2, 3]}
          linhas={b.porPontoVenda.map((p) => [p.pontoVenda, p.quantidade, formatarDinheiro(p.ingressos), formatarDinheiro(p.taxas)])}
        />
      </Quadro>

      {b.cortesias.quantidade > 0 && (
        <Quadro titulo="Cortesias por área">
          <Tabela colunas={['Área', 'Qtd.']} direita={[1]} linhas={b.cortesias.porArea.map((c) => [c.area, c.quantidade])} />
        </Quadro>
      )}
    </div>
  );
}

function Quadro({ titulo, children, largo }: { titulo: string; children: ReactNode; largo?: boolean }) {
  return (
    <section className={`rounded border bg-superficie p-4 ${largo ? 'lg:col-span-2' : ''}`}>
      <h2 className="mb-3 font-medium">{titulo}</h2>
      {children}
    </section>
  );
}

function Linha({ rotulo, valor, detalhe, forte, destaque }: { rotulo: string; valor: number; detalhe?: string; forte?: boolean; destaque?: boolean }) {
  return (
    <tr className={forte ? 'border-t' : ''}>
      <td className={`py-1.5 ${forte ? 'font-medium' : ''}`}>
        {rotulo}
        {detalhe && <span className="block text-xs text-suave">{detalhe}</span>}
      </td>
      <td className={`py-1.5 text-right whitespace-nowrap ${forte ? 'font-semibold' : ''} ${destaque ? (valor < 0 ? 'text-perigo' : 'text-sucesso') : ''} ${!forte && valor < 0 ? 'text-suave' : ''}`}>
        {formatarDinheiro(valor)}
      </td>
    </tr>
  );
}

function Info({ rotulo, valor, aviso }: { rotulo: string; valor: string; aviso?: boolean }) {
  return (
    <tr className="border-t first:border-t-0">
      <td className="py-1.5 text-suave">{rotulo}</td>
      <td className={`py-1.5 text-right ${aviso ? 'text-aviso font-medium' : ''}`}>{valor}</td>
    </tr>
  );
}

function Tabela({ colunas, linhas, rodape, direita = [] }: { colunas: string[]; linhas: ReactNode[][]; rodape?: ReactNode[]; direita?: number[] }) {
  const alinhar = (i: number) => (direita.includes(i) ? 'text-right' : 'text-left');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-suave">
          <tr>{colunas.map((c, i) => <th key={c} className={`pb-2 font-medium ${alinhar(i)}`}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {linhas.map((l, j) => (
            <tr key={j} className="border-t">
              {l.map((v, i) => <td key={i} className={`py-1.5 whitespace-nowrap ${alinhar(i)}`}>{v}</td>)}
            </tr>
          ))}
          {linhas.length === 0 && <tr><td colSpan={colunas.length} className="py-3 text-center text-suave">Nada ainda.</td></tr>}
        </tbody>
        {rodape && linhas.length > 0 && (
          <tfoot>
            <tr className="border-t font-medium">{rodape.map((v, i) => <td key={i} className={`pt-2 ${alinhar(i)}`}>{v}</td>)}</tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
