export function EmConstrucao({ titulo, fase }: { titulo: string; fase: number }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold">{titulo}</h1>
      <p className="mt-2 text-slate-500">
        Em construção: entra na fase {fase} do roadmap (PLANO-NOVO-SISTEMA.md, seção 6).
      </p>
    </div>
  );
}
