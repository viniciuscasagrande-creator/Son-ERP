import { createHmac, randomBytes } from 'node:crypto';

// Sem letras e números que se confundem (0/O, 1/I/L) para quem digita o código no balcão.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function gerarCodigo(tamanho: number) {
  const bytes = randomBytes(tamanho);
  let s = '';
  for (const b of bytes) s += ALFABETO[b % ALFABETO.length];
  return s;
}

/**
 * Conteúdo do QR do ingresso: "DI1.<código>.<assinatura>". A assinatura (HMAC-SHA256 com
 * QR_HMAC_SECRET) impede inventar códigos; a portaria (fase 9) confere a assinatura e o uso único.
 */
export function conteudoQr(codigo: string, segredo: string) {
  const assinatura = createHmac('sha256', segredo).update(`DI1.${codigo}`).digest('base64url').slice(0, 16);
  return `DI1.${codigo}.${assinatura}`;
}
