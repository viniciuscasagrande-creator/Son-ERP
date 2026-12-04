import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, enviar } from '../../lib/api';
import { Botao, Campo, MensagemErro } from '../../components/ui';
import type { Perfil, PermissaoDisponivel } from './tipos';

export function PerfisAba() {
  const qc = useQueryClient();
  const perfis = useQuery({ queryKey: ['perfis'], queryFn: () => api<Perfil[]>('/perfis') });
  const disponiveis = useQuery({
    queryKey: ['perfis', 'permissoes'],
    queryFn: () => api<PermissaoDisponivel[]>('/perfis/permissoes'),
  });
  const [selecionado, setSelecionado] = useState<number | 'novo' | null>(null);
  const [nome, setNome] = useState('');
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [salvo, setSalvo] = useState(false);

  const atual = perfis.data?.find((p) => p.id === selecionado);

  useEffect(() => {
    setSalvo(false);
    if (selecionado === 'novo') {
      setNome('');
      setMarcadas(new Set());
    } else if (atual) {
      setNome(atual.nome);
      setMarcadas(new Set(atual.permissoes));
    }
  }, [selecionado, atual]);

  const grupos = useMemo(() => {
    const g = new Map<string, PermissaoDisponivel[]>();
    disponiveis.data?.forEach((p) => g.set(p.grupo, [...(g.get(p.grupo) ?? []), p]));
    return [...g.entries()];
  }, [disponiveis.data]);

  const salvar = useMutation({
    mutationFn: () => {
      const corpo = { nome, permissoes: [...marcadas] };
      return selecionado === 'novo'
        ? enviar<Perfil>('/perfis', 'POST', corpo)
        : enviar<Perfil>(`/perfis/${selecionado}`, 'PUT', corpo);
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ['perfis'] });
      setSelecionado(p.id);
      setSalvo(true);
    },
  });

  const alternar = (chave: string) => {
    const nova = new Set(marcadas);
    if (nova.has(chave)) nova.delete(chave);
    else nova.add(chave);
    setMarcadas(nova);
    setSalvo(false);
  };

  return (
    <div className="flex flex-col gap-4 md:flex-row">
      <div className="w-full shrink-0 md:w-64">
        <div className="overflow-hidden rounded border bg-white">
          {perfis.data?.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelecionado(p.id)}
              className={`flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm last:border-b-0 ${
                selecionado === p.id ? 'bg-slate-100 font-medium' : 'hover:bg-slate-50'
              }`}
            >
              {p.nome}
              <span className="text-xs text-slate-500">{p._count?.usuarios ?? 0} usuário(s)</span>
            </button>
          ))}
        </div>
        <Botao variante="secundario" className="mt-2 w-full" onClick={() => setSelecionado('novo')}>
          Novo perfil
        </Botao>
      </div>

      <div className="flex-1">
        {selecionado === null ? (
          <p className="text-slate-500">Selecione um perfil para ver e editar as permissões.</p>
        ) : (
          <form
            className="flex flex-col gap-4 rounded border bg-white p-4"
            onSubmit={(e) => {
              e.preventDefault();
              salvar.mutate();
            }}
          >
            <div className="max-w-sm">
              <Campo label="Nome do perfil" value={nome} onChange={(e) => { setNome(e.target.value); setSalvo(false); }} />
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {grupos.map(([grupo, itens]) => (
                <fieldset key={grupo} className="rounded border p-3">
                  <legend className="px-1 text-sm font-medium">{grupo}</legend>
                  {itens.map((p) => (
                    <label key={p.chave} className="flex items-center gap-2 py-0.5 text-sm">
                      <input type="checkbox" checked={marcadas.has(p.chave)} onChange={() => alternar(p.chave)} />
                      {p.descricao}
                    </label>
                  ))}
                </fieldset>
              ))}
            </div>
            <p className="text-xs text-slate-500">
              Mudanças valem para os usuários deste perfil em até 15 minutos (ou no próximo login).
            </p>
            <MensagemErro erro={salvar.error} />
            <div className="flex items-center gap-3">
              <Botao disabled={nome.trim().length < 2 || salvar.isPending}>Salvar perfil</Botao>
              {salvo && <span className="text-sm text-green-700">Salvo.</span>}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
