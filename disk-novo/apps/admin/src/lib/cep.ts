export interface RespostaViaCep {
  erro?: boolean;
  logradouro: string;
  bairro: string;
  localidade: string;
  uf: string;
}

/** Busca rua, bairro, cidade e UF pelo CEP no ViaCEP (serviço público e gratuito). */
export async function buscarCep(cep: string): Promise<RespostaViaCep | null> {
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
    if (!r.ok) return null;
    const j = (await r.json()) as RespostaViaCep;
    return j.erro ? null : j;
  } catch {
    return null;
  }
}
