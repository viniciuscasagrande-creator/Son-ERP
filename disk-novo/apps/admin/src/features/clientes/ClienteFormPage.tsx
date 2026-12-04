import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatarCpf,
  formatarTelefone,
  OrigemClienteRotulo,
  StatusCliente,
  StatusClienteRotulo,
} from '@disk/shared';
import { api, enviar } from '../../lib/api';
import { useTemPermissao } from '../../lib/sessao';
import { Botao, Campo, dataHora, MensagemErro, Selecao } from '../../components/ui';
import { EnderecosForm } from './EnderecosForm';
import { ComentariosAba } from './ComentariosAba';
import { LogClienteAba } from './LogClienteAba';
import { enderecoVazio, type Cliente, type Endereco } from './tipos';

interface Form {
  nome: string;
  cpf: string;
  rg: string;
  nascimento: string;
  email: string;
  telResidencial: string;
  celular: string;
  status: StatusCliente;
  aceitaEmail: boolean;
  aceitaWhatsapp: boolean;
  aceitaSms: boolean;
  enderecos: Endereco[];
}

const formVazio: Form = {
  nome: '',
  cpf: '',
  rg: '',
  nascimento: '',
  email: '',
  telResidencial: '',
  celular: '',
  status: 'NORMAL',
  aceitaEmail: false,
  aceitaWhatsapp: false,
  aceitaSms: false,
  enderecos: [enderecoVazio(true)],
};

function paraForm(c: Cliente): Form {
  return {
    nome: c.nome,
    cpf: c.cpf ? formatarCpf(c.cpf) : '',
    rg: c.rg ?? '',
    nascimento: c.nascimento?.slice(0, 10) ?? '',
    email: c.email ?? '',
    telResidencial: c.telResidencial ? formatarTelefone(c.telResidencial) : '',
    celular: c.celular ? formatarTelefone(c.celular) : '',
    status: c.status,
    aceitaEmail: c.aceitaEmail,
    aceitaWhatsapp: c.aceitaWhatsapp,
    aceitaSms: c.aceitaSms,
    enderecos: c.enderecos.length ? c.enderecos : [],
  };
}

/** Endereço em branco (nem rua nem cidade) é ignorado ao salvar. */
const enderecoPreenchido = (e: Endereco) => !!(e.rua.trim() || e.cidade.trim() || e.cep?.trim());

const abas = [
  { id: 'info', titulo: 'Informações' },
  { id: 'preferencias', titulo: 'Preferências' },
  { id: 'comentarios', titulo: 'Comentários', soExistente: true },
  { id: 'pedidos', titulo: 'Histórico de Pedidos', soExistente: true },
  { id: 'fidelidade', titulo: 'Cartão Fidelidade', soExistente: true },
  { id: 'log', titulo: 'Log', soExistente: true, permissao: 'auditoria.ver' },
] as const;
type Aba = (typeof abas)[number]['id'];

// Equivalente à janela "Cadastro de Cliente" do Sige, em /clientes/novo e /clientes/:id.
export function ClienteFormPage() {
  const { id } = useParams();
  const novo = id === 'novo';
  const clienteId = novo ? null : Number(id);
  const tem = useTemPermissao();
  const podeEditar = tem('clientes.editar');
  const navegar = useNavigate();
  const qc = useQueryClient();
  const [aba, setAba] = useState<Aba>('info');
  const [form, setForm] = useState<Form>(formVazio);
  const [alterado, setAlterado] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const cliente = useQuery({
    queryKey: ['cliente', clienteId],
    enabled: clienteId !== null && !Number.isNaN(clienteId),
    queryFn: () => api<Cliente>(`/clientes/${clienteId}`),
  });

  useEffect(() => {
    if (cliente.data) {
      setForm(paraForm(cliente.data));
      setAlterado(false);
    }
  }, [cliente.data]);

  const mudar = (parcial: Partial<Form>) => {
    setForm((f) => ({ ...f, ...parcial }));
    setAlterado(true);
    setSalvo(false);
  };

  const salvar = useMutation({
    mutationFn: () => {
      const corpo = {
        ...form,
        nome: form.nome,
        nascimento: form.nascimento || null,
        enderecos: form.enderecos.filter(enderecoPreenchido),
      };
      return novo
        ? enviar<Cliente>('/clientes', 'POST', corpo)
        : enviar<Cliente>(`/clientes/${clienteId}`, 'PATCH', corpo);
    },
    onSuccess: (c) => {
      qc.setQueryData(['cliente', c.id], c);
      qc.invalidateQueries({ queryKey: ['clientes'] });
      qc.invalidateQueries({ queryKey: ['auditoria'] });
      setAlterado(false);
      setSalvo(true);
      if (novo) navegar(`/clientes/${c.id}`, { replace: true });
    },
  });

  if (cliente.isLoading) return <p className="text-slate-500">Carregando...</p>;
  if (cliente.error) {
    return (
      <div>
        <MensagemErro erro={cliente.error} />
        <Link to="/clientes" className="mt-3 inline-block text-sm hover:underline">‹ Voltar para a pesquisa</Link>
      </div>
    );
  }

  const c = cliente.data;
  const titulo = novo ? 'Novo cliente' : c?.nome;

  return (
    <div className="max-w-5xl">
      <button onClick={() => navegar(-1)} className="text-sm text-slate-500 hover:underline">
        ‹ Voltar
      </button>
      <div className="mt-1 flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-semibold">{titulo}</h1>
        {c && (
          <span className="text-sm text-slate-500">
            Código {c.codigoLegado ?? c.id} · cadastrado em {dataHora(c.criadoEm)} via {OrigemClienteRotulo[c.origem]}
          </span>
        )}
      </div>

      <div className="mt-4 flex gap-1 overflow-x-auto border-b">
        {abas
          .filter((a) => !('permissao' in a) || tem(a.permissao))
          .map((a) => {
            const bloqueada = 'soExistente' in a && novo;
            return (
              <button
                key={a.id}
                disabled={bloqueada}
                title={bloqueada ? 'Salve o cliente primeiro' : undefined}
                onClick={() => setAba(a.id)}
                className={`-mb-px border-b-2 px-4 py-2 text-sm whitespace-nowrap disabled:opacity-40 ${
                  aba === a.id ? 'border-slate-900 font-medium' : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {a.titulo}
              </button>
            );
          })}
      </div>

      <div className="mt-4">
        {(aba === 'info' || aba === 'preferencias') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              salvar.mutate();
            }}
          >
            <fieldset disabled={!podeEditar} className="flex flex-col gap-4">
              {aba === 'info' ? (
                <>
                  <div className="grid grid-cols-1 gap-3 rounded border bg-white p-4 md:grid-cols-3">
                    <div className="md:col-span-2">
                      <Campo label="Nome *" value={form.nome} onChange={(e) => mudar({ nome: e.target.value })} autoFocus={novo} />
                    </div>
                    <Selecao label="Status" value={form.status} onChange={(e) => mudar({ status: e.target.value as StatusCliente })}>
                      {Object.values(StatusCliente).map((s) => (
                        <option key={s} value={s}>{StatusClienteRotulo[s]}</option>
                      ))}
                    </Selecao>
                    <Campo label="CPF" value={form.cpf} inputMode="numeric" onChange={(e) => mudar({ cpf: formatarCpf(e.target.value) })} />
                    <Campo label="RG" value={form.rg} onChange={(e) => mudar({ rg: e.target.value })} />
                    <Campo label="Nascimento" type="date" value={form.nascimento} onChange={(e) => mudar({ nascimento: e.target.value })} />
                    <div className="md:col-span-1">
                      <Campo label="E-mail" type="email" value={form.email} onChange={(e) => mudar({ email: e.target.value })} />
                    </div>
                    <Campo label="Celular" value={form.celular} inputMode="tel" onChange={(e) => mudar({ celular: formatarTelefone(e.target.value) })} />
                    <Campo label="Telefone residencial" value={form.telResidencial} inputMode="tel" onChange={(e) => mudar({ telResidencial: formatarTelefone(e.target.value) })} />
                  </div>

                  <EnderecosForm enderecos={form.enderecos} aoMudar={(enderecos) => mudar({ enderecos })} podeEditar={podeEditar} />
                </>
              ) : (
                <div className="rounded border bg-white p-4">
                  <h2 className="font-medium">Autorizações de contato</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Marque só o que o cliente autorizou (LGPD). A data da autorização fica registrada.
                  </p>
                  <div className="mt-3 flex flex-col gap-2 text-sm">
                    {(
                      [
                        ['aceitaEmail', 'Aceita receber novidades por e-mail'],
                        ['aceitaWhatsapp', 'Aceita receber mensagens por WhatsApp'],
                        ['aceitaSms', 'Aceita receber SMS'],
                      ] as const
                    ).map(([campo, texto]) => (
                      <label key={campo} className="flex items-center gap-2">
                        <input type="checkbox" checked={form[campo]} onChange={(e) => mudar({ [campo]: e.target.checked })} />
                        {texto}
                      </label>
                    ))}
                  </div>
                  {c?.consentimentoEm && (
                    <p className="mt-3 text-xs text-slate-500">Autorizado em {dataHora(c.consentimentoEm)}.</p>
                  )}
                  <p className="mt-4 text-xs text-slate-400">
                    Gêneros e locais favoritos entram quando o cadastro de eventos existir (fase 4).
                  </p>
                </div>
              )}
            </fieldset>

            <div className="sticky bottom-0 mt-4 flex items-center gap-3 border-t bg-slate-50 py-3">
              {podeEditar ? (
                <>
                  <Botao disabled={!alterado || form.nome.trim().length < 3 || salvar.isPending}>
                    {salvar.isPending ? 'Salvando...' : novo ? 'Cadastrar cliente' : 'Salvar'}
                  </Botao>
                  {alterado && !novo && (
                    <Botao type="button" variante="secundario" onClick={() => c && (setForm(paraForm(c)), setAlterado(false))}>
                      Desfazer alterações
                    </Botao>
                  )}
                  {salvo && <span className="text-sm text-green-700">Salvo.</span>}
                </>
              ) : (
                <span className="text-sm text-slate-500">Somente leitura: seu perfil não pode editar clientes.</span>
              )}
              <div className="flex-1">
                <MensagemErro erro={salvar.error} />
              </div>
            </div>
          </form>
        )}

        {aba === 'comentarios' && c && <ComentariosAba cliente={c} podeEditar={podeEditar} />}
        {aba === 'pedidos' && (
          <p className="text-slate-500">
            Os últimos pedidos do cliente aparecem aqui quando o módulo de vendas existir (fase 6).
          </p>
        )}
        {aba === 'fidelidade' && (
          <p className="text-slate-500">Cartão fidelidade entra na fase 12 do roadmap.</p>
        )}
        {aba === 'log' && c && <LogClienteAba clienteId={c.id} />}
      </div>
    </div>
  );
}
