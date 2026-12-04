import { useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatarCep, formatarDocumento, formatarTelefone, somenteDigitos, UFS } from '@disk/shared';
import { api, enviar, type Pagina } from '../../lib/api';
import { buscarCep } from '../../lib/cep';
import { Botao, Campo, MensagemErro, Modal, Selecao } from '../../components/ui';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Registro = { id: number; ativo: boolean; [campo: string]: any };
type Valores = Record<string, unknown>;

export interface CampoCadastro {
  nome: string;
  label: string;
  tipo?: 'texto' | 'textarea' | 'numero' | 'selecao' | 'uf' | 'cep' | 'telefone' | 'documento' | 'checkbox' | 'local';
  /** Para tipo "selecao": valor → rótulo. */
  opcoes?: Record<string, string>;
  obrigatorio?: boolean;
  /** Ocupa a linha inteira do formulário. */
  inteiro?: boolean;
  dica?: string;
  visivel?: (v: Valores) => boolean;
}

export interface ConfigCadastroTela {
  id: string;
  titulo: string;
  /** Ex.: "local", "forma de pagamento" (usado em "Novo local"). */
  singular: string;
  novo: string;
  /** Rota da API, ex.: /locais */
  rota: string;
  colunas: { titulo: string; valor: (r: Registro) => ReactNode }[];
  campos: CampoCadastro[];
  padrao: Valores;
  /** Ajusta campos dependentes depois de cada mudança (ex.: tipo da modalidade → % do preço). */
  ajustar?: (novo: Valores, anterior: Valores) => Valores;
  formLargo?: boolean;
}

/** Lista com busca + formulário em janela, igual para todos os cadastros base. */
export function CadastroAba({ cfg }: { cfg: ConfigCadastroTela }) {
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState('true');
  const [editando, setEditando] = useState<Registro | 'novo' | null>(null);

  const lista = useQuery({
    queryKey: [cfg.rota, busca, ativo],
    placeholderData: keepPreviousData,
    queryFn: () => api<Pagina<Registro>>(`${cfg.rota}?${new URLSearchParams({ busca, ativo, pageSize: '200' })}`),
  });

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-72">
          <Campo label="Buscar (nome ou código)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="w-40">
          <Selecao label="Situação" value={ativo} onChange={(e) => setAtivo(e.target.value)}>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
            <option value="">Todos</option>
          </Selecao>
        </div>
        <Botao className="ml-auto" onClick={() => setEditando('novo')}>
          {cfg.novo}
        </Botao>
      </div>

      <div className="mt-3">
        <MensagemErro erro={lista.error} />
      </div>

      <div className="mt-2 overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              <th className="px-3 py-2 font-medium">Código</th>
              {cfg.colunas.map((c) => (
                <th key={c.titulo} className="px-3 py-2 font-medium">{c.titulo}</th>
              ))}
              <th className="px-3 py-2 font-medium">Situação</th>
            </tr>
          </thead>
          <tbody>
            {lista.data?.itens.map((r) => (
              <tr key={r.id} onClick={() => setEditando(r)} className="cursor-pointer border-t hover:bg-realce">
                <td className="px-3 py-2 text-suave">{r.codigoLegado ?? r.id}</td>
                {cfg.colunas.map((c) => (
                  <td key={c.titulo} className="px-3 py-2">{c.valor(r)}</td>
                ))}
                <td className="px-3 py-2">{r.ativo ? 'Ativo' : <span className="text-fraco">Inativo</span>}</td>
              </tr>
            ))}
            {lista.data?.itens.length === 0 && (
              <tr>
                <td colSpan={cfg.colunas.length + 2} className="px-3 py-6 text-center text-suave">
                  Nenhum cadastro encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {lista.data && lista.data.total > lista.data.itens.length && (
          <p className="border-t px-3 py-2 text-xs text-suave">
            Mostrando {lista.data.itens.length} de {lista.data.total}. Use a busca para refinar.
          </p>
        )}
      </div>

      {editando && (
        <FormCadastro cfg={cfg} registro={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />
      )}
    </div>
  );
}

/** Converte o registro da API em valores do formulário (null vira '' e documentos ganham máscara). */
function paraFormulario(cfg: ConfigCadastroTela, r: Registro | null): Valores {
  const v: Valores = { ...cfg.padrao, ativo: true };
  if (!r) return v;
  for (const c of cfg.campos) {
    const bruto = r[c.nome];
    if (c.tipo === 'checkbox') v[c.nome] = !!bruto;
    else if (bruto === null || bruto === undefined) v[c.nome] = '';
    else v[c.nome] = mascarar(c, String(bruto));
  }
  v.ativo = r.ativo;
  return v;
}

function mascarar(c: CampoCadastro, valor: string) {
  if (c.tipo === 'cep') return formatarCep(valor);
  if (c.tipo === 'telefone') return formatarTelefone(valor);
  if (c.tipo === 'documento') return formatarDocumento(valor);
  return valor;
}

/** Monta o corpo para a API: números convertidos, campos ocultos vazios. A API limpa os dígitos. */
function paraApi(cfg: ConfigCadastroTela, v: Valores) {
  const corpo: Valores = { ativo: v.ativo };
  for (const c of cfg.campos) {
    const valor = c.visivel && !c.visivel(v) ? '' : v[c.nome];
    if (c.tipo === 'numero' || c.tipo === 'local') corpo[c.nome] = valor === '' || valor === undefined ? null : Number(valor);
    else if (c.tipo === 'checkbox') corpo[c.nome] = !!valor;
    else corpo[c.nome] = valor ?? '';
  }
  return corpo;
}

function FormCadastro({ cfg, registro, aoFechar }: { cfg: ConfigCadastroTela; registro: Registro | null; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState<Valores>(() => paraFormulario(cfg, registro));
  const [avisoCep, setAvisoCep] = useState('');
  const temLocal = cfg.campos.some((c) => c.tipo === 'local');
  const locais = useQuery({
    queryKey: ['/locais', 'selecao'],
    enabled: temLocal,
    queryFn: () => api<Pagina<Registro>>('/locais?ativo=true&pageSize=200'),
  });

  const mudar = (nome: string, valor: unknown) =>
    setV((anterior) => {
      const novo = { ...anterior, [nome]: valor };
      return cfg.ajustar ? cfg.ajustar(novo, anterior) : novo;
    });

  // CEP completo: preenche rua, bairro, cidade e UF que estiverem em branco (não apaga o que foi digitado).
  const aoDigitarCep = async (valor: string) => {
    mudar('cep', formatarCep(valor));
    const d = somenteDigitos(valor);
    setAvisoCep('');
    if (d.length !== 8) return;
    const r = await buscarCep(d);
    if (!r) return setAvisoCep('CEP não encontrado.');
    setV((a) => ({
      ...a,
      rua: a.rua || r.logradouro,
      bairro: a.bairro || r.bairro,
      cidade: a.cidade || r.localidade,
      uf: a.uf || r.uf,
    }));
  };

  const salvar = useMutation({
    mutationFn: () =>
      registro
        ? enviar<Registro>(`${cfg.rota}/${registro.id}`, 'PUT', paraApi(cfg, v))
        : enviar<Registro>(cfg.rota, 'POST', paraApi(cfg, v)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [cfg.rota] });
      aoFechar();
    },
  });

  const faltando = cfg.campos.some(
    (c) => c.obrigatorio && (!c.visivel || c.visivel(v)) && String(v[c.nome] ?? '').trim() === '',
  );

  const renderCampo = (c: CampoCadastro) => {
    const valor = (v[c.nome] ?? '') as string;
    const rotulo = c.label + (c.obrigatorio ? ' *' : '');
    switch (c.tipo) {
      case 'checkbox':
        return (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!v[c.nome]} onChange={(e) => mudar(c.nome, e.target.checked)} />
            {c.label}
          </label>
        );
      case 'textarea':
        return (
          <label className="flex flex-col gap-1 text-sm">
            {rotulo}
            <textarea className="min-h-20 rounded border px-2 py-1.5" value={valor} onChange={(e) => mudar(c.nome, e.target.value)} />
          </label>
        );
      case 'selecao':
      case 'uf':
      case 'local': {
        const opcoes: [string, string][] =
          c.tipo === 'uf'
            ? UFS.map((u) => [u, u])
            : c.tipo === 'local'
              ? (locais.data?.itens ?? []).map((l) => [String(l.id), `${l.nome} (${l.cidade}/${l.uf})`])
              : Object.entries(c.opcoes ?? {});
        return (
          <Selecao label={rotulo} value={valor} onChange={(e) => mudar(c.nome, e.target.value)}>
            <option value="">{c.obrigatorio ? 'Selecione...' : '-'}</option>
            {opcoes.map(([valorOpcao, texto]) => (
              <option key={valorOpcao} value={valorOpcao}>{texto}</option>
            ))}
          </Selecao>
        );
      }
      case 'cep':
        return <Campo label={rotulo} value={valor} inputMode="numeric" onChange={(e) => aoDigitarCep(e.target.value)} erro={avisoCep} />;
      case 'numero':
        return <Campo label={rotulo} type="number" min={0} value={valor} onChange={(e) => mudar(c.nome, e.target.value)} />;
      case 'telefone':
      case 'documento':
        return <Campo label={rotulo} value={valor} inputMode="numeric" onChange={(e) => mudar(c.nome, mascarar(c, e.target.value))} />;
      default:
        return <Campo label={rotulo} value={valor} onChange={(e) => mudar(c.nome, e.target.value)} />;
    }
  };

  return (
    <Modal
      titulo={registro ? `Editar ${cfg.singular}` : cfg.novo}
      aoFechar={aoFechar}
      larga={cfg.formLargo}
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate();
        }}
      >
        <div className={`grid grid-cols-1 gap-3 ${cfg.formLargo ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
          {cfg.campos
            .filter((c) => !c.visivel || c.visivel(v))
            .map((c) => (
              <div key={c.nome} className={c.inteiro ? 'md:col-span-full' : ''}>
                {renderCampo(c)}
                {c.dica && <p className="mt-0.5 text-xs text-suave">{c.dica}</p>}
              </div>
            ))}
        </div>
        {registro && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!v.ativo} onChange={(e) => mudar('ativo', e.target.checked)} />
            Ativo (inativo sai das listas de seleção, mas o histórico é mantido)
          </label>
        )}
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={faltando || salvar.isPending}>Salvar</Botao>
        </div>
      </form>
    </Modal>
  );
}
