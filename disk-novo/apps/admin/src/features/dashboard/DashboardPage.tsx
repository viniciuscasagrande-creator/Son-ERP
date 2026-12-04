import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';

function Status({ label, ok, detalhe }: { label: string; ok?: boolean; detalhe?: string }) {
  const cor = ok === undefined ? 'bg-slate-300' : ok ? 'bg-green-500' : 'bg-red-500';
  return (
    <div className="flex items-center gap-3 rounded border bg-white px-4 py-3">
      <span className={`h-3 w-3 rounded-full ${cor}`} />
      <span className="font-medium">{label}</span>
      {detalhe && <span className="text-sm text-slate-500">{detalhe}</span>}
    </div>
  );
}

export function DashboardPage() {
  const apiStatus = useQuery({
    queryKey: ['health'],
    queryFn: () => api<{ status: string }>('/health'),
  });
  const dbStatus = useQuery({
    queryKey: ['health', 'db'],
    queryFn: () => api<{ banco: string; detalhe?: string }>('/health/db'),
    enabled: apiStatus.isSuccess,
  });

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Início</h1>
      <p className="mt-1 text-slate-500">Situação dos serviços do sistema.</p>
      <div className="mt-6 flex flex-col gap-2">
        <Status
          label="API"
          ok={apiStatus.isLoading ? undefined : apiStatus.isSuccess}
          detalhe={apiStatus.isError ? 'Rode: pnpm dev:api' : undefined}
        />
        <Status
          label="Banco de dados"
          ok={dbStatus.data ? dbStatus.data.banco === 'ok' : undefined}
          detalhe={dbStatus.data?.banco === 'erro' ? 'Rode: pnpm db:up e pnpm db:migrate' : undefined}
        />
      </div>
    </div>
  );
}
