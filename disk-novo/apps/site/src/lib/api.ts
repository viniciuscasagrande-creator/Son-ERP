import 'server-only';

/** Leituras públicas feitas no servidor (páginas com SEO). */
const API = process.env.API_URL ?? 'http://localhost:3000';

export async function apiServidor<T>(caminho: string, revalidar = 30): Promise<T | null> {
  const r = await fetch(`${API}/api${caminho}`, { next: { revalidate: revalidar } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API ${r.status} em ${caminho}`);
  return r.json() as Promise<T>;
}
