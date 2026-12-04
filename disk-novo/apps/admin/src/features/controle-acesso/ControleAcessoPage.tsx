import { useState } from 'react';
import { useTemPermissao } from '../../lib/sessao';
import { UsuariosAba } from './UsuariosAba';
import { PerfisAba } from './PerfisAba';
import { LogAba } from './LogAba';

const abas = [
  { id: 'usuarios', titulo: 'Usuários' },
  { id: 'perfis', titulo: 'Perfis' },
  { id: 'log', titulo: 'Log de alterações', permissao: 'auditoria.ver' },
] as const;

export function ControleAcessoPage() {
  const tem = useTemPermissao();
  const [aba, setAba] = useState<(typeof abas)[number]['id']>('usuarios');

  return (
    <div>
      <h1 className="text-2xl font-semibold">Controle de acesso</h1>
      <div className="mt-4 flex gap-1 border-b">
        {abas
          .filter((a) => tem('permissao' in a ? a.permissao : undefined))
          .map((a) => (
            <button
              key={a.id}
              onClick={() => setAba(a.id)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm ${
                aba === a.id ? 'border-slate-900 font-medium' : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              {a.titulo}
            </button>
          ))}
      </div>
      <div className="mt-4">
        {aba === 'usuarios' && <UsuariosAba />}
        {aba === 'perfis' && <PerfisAba />}
        {aba === 'log' && <LogAba />}
      </div>
    </div>
  );
}
