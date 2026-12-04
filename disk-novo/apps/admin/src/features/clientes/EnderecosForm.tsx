import { useState } from 'react';
import { formatarCep, somenteDigitos, UFS } from '@disk/shared';
import { Botao, Campo, Selecao } from '../../components/ui';
import { enderecoVazio, type Endereco } from './tipos';

interface Props {
  enderecos: Endereco[];
  aoMudar: (enderecos: Endereco[]) => void;
  podeEditar: boolean;
}

interface RespostaViaCep {
  erro?: boolean;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
}

/** Busca rua, bairro, cidade e UF pelo CEP no ViaCEP (serviço público e gratuito). */
async function buscarCep(cep: string): Promise<RespostaViaCep | null> {
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    if (!r.ok) return null;
    const j = (await r.json()) as RespostaViaCep;
    return j.erro ? null : j;
  } catch {
    return null;
  }
}

export function EnderecosForm({ enderecos, aoMudar, podeEditar }: Props) {
  const [aviso, setAviso] = useState<Record<number, string>>({});

  const alterar = (i: number, parcial: Partial<Endereco>) =>
    aoMudar(enderecos.map((e, j) => (j === i ? { ...e, ...parcial } : e)));

  const tornarPrincipal = (i: number) => aoMudar(enderecos.map((e, j) => ({ ...e, principal: j === i })));

  const remover = (i: number) => {
    const resto = enderecos.filter((_, j) => j !== i);
    if (resto.length && !resto.some((e) => e.principal)) resto[0] = { ...resto[0], principal: true };
    aoMudar(resto);
  };

  const aoSairDoCep = async (i: number) => {
    const cep = somenteDigitos(enderecos[i].cep ?? '');
    if (cep.length !== 8) return;
    setAviso((a) => ({ ...a, [i]: 'Buscando CEP...' }));
    const r = await buscarCep(cep);
    if (!r) {
      setAviso((a) => ({ ...a, [i]: 'CEP não encontrado. Preencha o endereço à mão.' }));
      return;
    }
    setAviso((a) => ({ ...a, [i]: '' }));
    const e = enderecos[i];
    // Só preenche o que estiver vazio, para não apagar o que o atendente digitou.
    alterar(i, {
      rua: e.rua || r.logradouro.toUpperCase(),
      bairro: e.bairro || r.bairro.toUpperCase(),
      cidade: e.cidade || r.localidade.toUpperCase(),
      uf: e.uf || r.uf,
    });
  };

  return (
    <div className="rounded border bg-white p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Endereços</h2>
        {podeEditar && (
          <Botao type="button" variante="secundario" onClick={() => aoMudar([...enderecos, enderecoVazio(enderecos.length === 0)])}>
            + Adicionar endereço
          </Botao>
        )}
      </div>

      {enderecos.length === 0 && <p className="mt-3 text-sm text-slate-500">Nenhum endereço cadastrado.</p>}

      <div className="mt-3 flex flex-col gap-4">
        {enderecos.map((e, i) => (
          <div key={e.id ?? `novo-${i}`} className={`rounded border p-3 ${e.principal ? 'border-slate-400' : ''}`}>
            <div className="mb-2 flex items-center gap-3 text-sm">
              <span className="font-medium">Endereço {i + 1}</span>
              <label className="flex items-center gap-1">
                <input type="radio" name="principal" checked={e.principal} onChange={() => tornarPrincipal(i)} />
                Principal
              </label>
              {podeEditar && (
                <button type="button" onClick={() => remover(i)} className="ml-auto text-red-600 hover:underline">
                  Remover
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
              <div className="col-span-1 md:col-span-1">
                <Campo
                  label="CEP"
                  value={e.cep ? formatarCep(e.cep) : ''}
                  inputMode="numeric"
                  onChange={(ev) => alterar(i, { cep: formatarCep(ev.target.value) })}
                  onBlur={() => aoSairDoCep(i)}
                  erro={aviso[i] || undefined}
                />
              </div>
              <div className="col-span-2 md:col-span-4">
                <Campo label="Rua *" value={e.rua} onChange={(ev) => alterar(i, { rua: ev.target.value })} />
              </div>
              <Campo label="Número" value={e.numero ?? ''} onChange={(ev) => alterar(i, { numero: ev.target.value })} />
              <div className="col-span-2 md:col-span-2">
                <Campo label="Complemento" value={e.complemento ?? ''} onChange={(ev) => alterar(i, { complemento: ev.target.value })} />
              </div>
              <div className="col-span-2 md:col-span-2">
                <Campo label="Bairro" value={e.bairro ?? ''} onChange={(ev) => alterar(i, { bairro: ev.target.value })} />
              </div>
              <div className="col-span-1 md:col-span-1">
                <Campo label="Cidade *" value={e.cidade} onChange={(ev) => alterar(i, { cidade: ev.target.value })} />
              </div>
              <Selecao label="UF *" value={e.uf} onChange={(ev) => alterar(i, { uf: ev.target.value })}>
                <option value="">--</option>
                {UFS.map((uf) => (
                  <option key={uf} value={uf}>{uf}</option>
                ))}
              </Selecao>
              <div className="col-span-2 md:col-span-6">
                <Campo label="Referência" value={e.referencia ?? ''} onChange={(ev) => alterar(i, { referencia: ev.target.value })} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
