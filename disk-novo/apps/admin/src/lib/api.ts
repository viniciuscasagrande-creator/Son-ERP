import { sessao, type Sessao } from './sessao';

export class ErroApi extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function chamar(caminho: string, init: RequestInit | undefined, token?: string) {
  return fetch(`/api${caminho}`, {
    ...init,
    headers: {
      // FormData (envio de arquivo): o navegador monta o Content-Type com o boundary.
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  });
}

// Um único refresh em andamento, mesmo que várias requisições recebam 401 juntas.
let renovando: Promise<boolean> | null = null;

function renovarSessao(): Promise<boolean> {
  const s = sessao.obter();
  if (!s) return Promise.resolve(false);
  renovando ??= chamar('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: s.refreshToken }),
  })
    .then(async (r) => {
      if (!r.ok) return false;
      sessao.definir((await r.json()) as Sessao);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      renovando = null;
    });
  return renovando;
}

async function chamarAutenticado(caminho: string, init?: RequestInit) {
  let resp = await chamar(caminho, init, sessao.obter()?.accessToken);

  if (resp.status === 401 && sessao.obter() && !caminho.startsWith('/auth/login')) {
    if (await renovarSessao()) {
      resp = await chamar(caminho, init, sessao.obter()?.accessToken);
    }
    if (resp.status === 401) sessao.sair();
  }

  if (!resp.ok) {
    const corpo = await resp.json().catch(() => ({}));
    const msg = Array.isArray(corpo.message) ? corpo.message.join(', ') : corpo.message;
    throw new ErroApi(
      resp.status === 413 ? 'Arquivo grande demais' : (msg ?? `Erro ${resp.status}`),
      resp.status,
    );
  }
  return resp;
}

/** Chama a API com o token da sessão; renova o token sozinho quando expira. */
export async function api<T>(caminho: string, init?: RequestInit): Promise<T> {
  return (await chamarAutenticado(caminho, init)).json() as Promise<T>;
}

/** Envia um arquivo (multipart) com campos extras. */
export function enviarArquivo<T>(caminho: string, arquivo: File, campos: Record<string, string> = {}) {
  const form = new FormData();
  form.append('arquivo', arquivo);
  for (const [k, v] of Object.entries(campos)) form.append(k, v);
  return api<T>(caminho, { method: 'POST', body: form });
}

/** Baixa um arquivo protegido (com token) e entrega ao navegador como download. */
export async function baixar(caminho: string, nome: string) {
  const resp = await chamarAutenticado(caminho);
  const url = URL.createObjectURL(await resp.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const enviar = <T>(caminho: string, metodo: string, corpo?: unknown) =>
  api<T>(caminho, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) });

export interface Pagina<T> {
  itens: T[];
  total: number;
  page: number;
  pageSize: number;
}
