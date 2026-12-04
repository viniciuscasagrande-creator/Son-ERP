import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PermissoesEventoInfo, todasPermissoesEvento, type PermissaoEvento } from '@disk/shared';
import { api } from '../../../lib/api';
import { useCadastro } from '../useCadastro';
import { Botao, Selecao } from '../../../components/ui';
import type { AbaEventoProps } from '../EventoFormPage';
import { BarraSalvar, Secao, useSalvarEvento } from './comum';

interface Responsavel {
  usuarioId: number;
  nome: string;
  login: string;
  produtorId: number;
  produtor: string;
  permissoes: string[];
}

interface Disponivel {
  id: number;
  nome: string;
  login: string;
  produtor: { id: number; nomeFantasia: string };
}

// Permissões agrupadas como na tela do Sige.
const grupos = todasPermissoesEvento.reduce<Record<string, PermissaoEvento[]>>((acc, p) => {
  (acc[PermissoesEventoInfo[p].grupo] ??= []).push(p);
  return acc;
}, {});

interface Ligado {
  id: number;
  nome: string;
  principal: boolean;
}

export function ProdutoresAba({ evento: e, podeEditar }: AbaEventoProps) {
  const salvar = useSalvarEvento(e.id);
  const produtores = useCadastro('/produtores');
  const nomeProdutor = (p: { [campo: string]: unknown }) => `${String(p.nomeFantasia)}${p.sigla ? ` (${String(p.sigla)})` : ''}`;
  const [lista, setLista] = useState<Ligado[]>(
    e.produtores.map((p) => ({ id: p.produtor.id, nome: nomeProdutor(p.produtor), principal: p.principal })),
  );
  const [adicionar, setAdicionar] = useState('');
  const disponiveis = (produtores.data ?? []).filter((p) => !lista.some((l) => l.id === p.id));
  const [responsaveis, setResponsaveis] = useState<Responsavel[]>(
    e.responsaveis.map((r) => ({
      usuarioId: r.usuarioId,
      nome: r.usuario.nome,
      login: r.usuario.login,
      produtorId: r.produtorId,
      produtor: r.produtor.nomeFantasia,
      permissoes: r.permissoes,
    })),
  );
  const [novoResp, setNovoResp] = useState('');
  const idsProdutores = lista.map((l) => l.id).join(',');
  const candidatos = useQuery({
    queryKey: ['responsaveis-disponiveis', e.id, idsProdutores],
    enabled: podeEditar,
    queryFn: () => api<Disponivel[]>(`/eventos/${e.id}/responsaveis-disponiveis?produtores=${idsProdutores}`),
  });
  const livres = (candidatos.data ?? []).filter((u) => !responsaveis.some((r) => r.usuarioId === u.id));
  // Responsável cujo produtor saiu da lista também sai (a API faz o mesmo).
  const respValidos = responsaveis.filter((r) => lista.some((l) => l.id === r.produtorId));
  const mudarPermissoes = (usuarioId: number, f: (atuais: string[]) => string[]) =>
    setResponsaveis(responsaveis.map((r) => (r.usuarioId === usuarioId ? { ...r, permissoes: f(r.permissoes) } : r)));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        salvar.mutate({
          produtores: lista.map((l) => ({ id: l.id, principal: l.principal })),
          responsaveis: respValidos.map((r) => ({ usuarioId: r.usuarioId, permissoes: r.permissoes })),
        });
      }}
    >
      <Secao titulo="Produtores do evento" dica="O principal recebe o repasse e aparece no borderô.">
        {lista.length === 0 && <p className="text-sm text-suave">Nenhum produtor ligado a este evento.</p>}
        <div className="flex flex-col divide-y">
          {lista.map((l) => (
            <div key={l.id} className="flex items-center gap-3 py-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="principal"
                  checked={l.principal}
                  disabled={!podeEditar}
                  onChange={() => setLista(lista.map((x) => ({ ...x, principal: x.id === l.id })))}
                />
                <span className={l.principal ? 'font-medium' : ''}>{l.nome}</span>
              </label>
              {l.principal && <span className="rounded bg-realce px-1.5 py-0.5 text-xs text-suave">principal</span>}
              {podeEditar && (
                <button
                  type="button"
                  className="ml-auto text-xs text-suave hover:text-perigo"
                  onClick={() => {
                    const resto = lista.filter((x) => x.id !== l.id);
                    if (l.principal && resto.length) resto[0] = { ...resto[0], principal: true };
                    setLista(resto);
                  }}
                >
                  Remover
                </button>
              )}
            </div>
          ))}
        </div>
        {podeEditar && (
          <div className="mt-3 flex items-end gap-2">
            <div className="w-72">
              <Selecao label="Adicionar produtor" value={adicionar} onChange={(ev) => setAdicionar(ev.target.value)}>
                <option value="">Selecione...</option>
                {disponiveis.map((p) => <option key={p.id} value={p.id}>{nomeProdutor(p)}</option>)}
              </Selecao>
            </div>
            <Botao
              type="button"
              variante="secundario"
              disabled={!adicionar}
              onClick={() => {
                const p = produtores.data?.find((x) => x.id === Number(adicionar));
                if (!p) return;
                setLista([...lista, { id: p.id, nome: nomeProdutor(p), principal: lista.length === 0 }]);
                setAdicionar('');
              }}
            >
              Adicionar
            </Botao>
          </div>
        )}
        {produtores.data?.length === 0 && (
          <p className="mt-2 text-xs text-aviso">Nenhum produtor cadastrado. Cadastre em Configuração &gt; Produtores.</p>
        )}
      </Secao>

      <Secao
        titulo="Responsáveis e permissões neste evento"
        dica="Usuários do tipo Produtor (Controle de Acesso) dos produtores acima. Eles só enxergam os eventos em que são responsáveis. Cada permissão vale quando a função chegar ao sistema (borderô, relatórios, tickets de promotor...)."
      >
        {respValidos.length === 0 && <p className="text-sm text-suave">Nenhum responsável.</p>}
        <div className="flex flex-col gap-3">
          {respValidos.map((r) => (
            <div key={r.usuarioId} className="rounded border p-3">
              <div className="flex flex-wrap items-baseline gap-2 text-sm">
                <span className="font-medium">{r.nome}</span>
                <span className="text-suave">{r.login} · {r.produtor}</span>
                <span className="text-xs text-fraco">{r.permissoes.length} de {todasPermissoesEvento.length}</span>
                {podeEditar && (
                  <span className="ml-auto flex gap-3 text-xs">
                    <button type="button" className="text-suave hover:underline" onClick={() => mudarPermissoes(r.usuarioId, () => [...todasPermissoesEvento])}>Marcar todas</button>
                    <button type="button" className="text-suave hover:underline" onClick={() => mudarPermissoes(r.usuarioId, () => [])}>Limpar</button>
                    <button type="button" className="text-suave hover:text-perigo" onClick={() => setResponsaveis(responsaveis.filter((x) => x.usuarioId !== r.usuarioId))}>Remover</button>
                  </span>
                )}
              </div>
              <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(grupos).map(([grupo, chaves]) => (
                  <div key={grupo}>
                    <p className="mb-1 text-xs font-medium text-suave">{grupo}</p>
                    {chaves.map((p) => (
                      <label key={p} className="flex items-center gap-2 py-0.5 text-sm">
                        <input
                          type="checkbox"
                          checked={r.permissoes.includes(p)}
                          disabled={!podeEditar}
                          onChange={(ev) =>
                            mudarPermissoes(r.usuarioId, (atuais) => (ev.target.checked ? [...atuais, p] : atuais.filter((x) => x !== p)))
                          }
                        />
                        {PermissoesEventoInfo[p].descricao}
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {podeEditar && (
          <div className="mt-3 flex items-end gap-2">
            <div className="w-72">
              <Selecao label="Adicionar responsável" value={novoResp} onChange={(ev) => setNovoResp(ev.target.value)}>
                <option value="">Selecione...</option>
                {livres.map((u) => (
                  <option key={u.id} value={u.id}>{u.nome} ({u.produtor.nomeFantasia})</option>
                ))}
              </Selecao>
            </div>
            <Botao
              type="button"
              variante="secundario"
              disabled={!novoResp}
              onClick={() => {
                const u = livres.find((x) => x.id === Number(novoResp));
                if (!u) return;
                setResponsaveis([
                  ...responsaveis,
                  { usuarioId: u.id, nome: u.nome, login: u.login, produtorId: u.produtor.id, produtor: u.produtor.nomeFantasia, permissoes: [] },
                ]);
                setNovoResp('');
              }}
            >
              Adicionar
            </Botao>
          </div>
        )}
        {podeEditar && lista.length > 0 && candidatos.data?.length === 0 && (
          <p className="mt-2 text-xs text-suave">
            Nenhum usuário de produtor para estes produtores. Crie em Controle de Acesso &gt; Usuários, com o tipo Produtor.
          </p>
        )}
      </Secao>
      <BarraSalvar podeEditar={podeEditar} salvando={salvar.isPending} salvo={salvar.salvo} erro={salvar.error} />
    </form>
  );
}
