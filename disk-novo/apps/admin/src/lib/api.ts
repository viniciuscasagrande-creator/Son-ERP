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
      'Content-Type': 'application/json',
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

/** Chama a API com o token da sessão; renova o token sozinho quando expira. */
export async function api<T>(caminho: string, init?: RequestInit): Promise<T> {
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
    throw new ErroApi(msg ?? `Erro ${resp.status}`, resp.status);
  }
  return resp.json() as Promise<T>;
}

export const enviar = <T>(caminho: string, metodo: string, corpo?: unknown) =>
  api<T>(caminho, { method: metodo, body: corpo === undefined ? undefined : JSON.stringify(corpo) });

export interface Pagina<T> {
  itens: T[];
  total: number;
  page: number;
  pageSize: number;
}
