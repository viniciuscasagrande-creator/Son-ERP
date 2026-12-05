export { formatarDinheiro, formatarCpf, somenteDigitos } from '@disk/shared';

const fuso = 'America/Sao_Paulo';
export const dataEvento = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { timeZone: fuso, weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dataLonga = (d: string) =>
  new Date(d).toLocaleString('pt-BR', { timeZone: fuso, weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const classificacao = (idade: number) => (idade === 0 ? 'Livre' : `${idade} anos`);
