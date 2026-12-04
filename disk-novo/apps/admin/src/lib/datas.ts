/** ISO da API → valor de <input type="datetime-local"> no horário do navegador ("2026-12-20T21:00"). */
export function paraInputDataHora(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Valor do <input type="datetime-local"> → ISO com fuso (ou null se vazio). */
export const deInputDataHora = (v: string) => (v ? new Date(v).toISOString() : null);

export const dataCurta = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) : '-';
