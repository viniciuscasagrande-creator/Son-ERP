import { useSearchParams } from 'react-router-dom';
import { CadastroAba } from './CadastroAba';
import { cadastros } from './cadastros';

// Menu Configuração: cadastros base usados nos eventos e nas vendas. A aba fica na URL (?aba=locais).
export function ConfiguracaoPage() {
  const [params, setParams] = useSearchParams();
  const atual = cadastros.find((c) => c.id === params.get('aba')) ?? cadastros[0];

  return (
    <div>
      <h1 className="text-2xl font-semibold">Configuração</h1>
      <div className="mt-4 flex flex-wrap gap-1 border-b">
        {cadastros.map((c) => (
          <button
            key={c.id}
            onClick={() => setParams({ aba: c.id })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${
              atual.id === c.id ? 'border-texto font-medium' : 'border-transparent text-suave hover:text-texto'
            }`}
          >
            {c.titulo}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {/* key: troca de aba recomeça a busca e fecha formulários abertos */}
        <CadastroAba key={atual.id} cfg={atual} />
      </div>
    </div>
  );
}
