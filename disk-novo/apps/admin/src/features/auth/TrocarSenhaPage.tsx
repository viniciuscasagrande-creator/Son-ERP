import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { enviar } from '../../lib/api';
import { sessao, useSessao, type Sessao } from '../../lib/sessao';
import { Botao, Campo, MensagemErro } from '../../components/ui';

export function TrocarSenhaPage() {
  const s = useSessao();
  const navegar = useNavigate();
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const obrigatoria = s?.usuario.trocarSenha;

  const trocar = useMutation({
    mutationFn: () => enviar<Sessao>('/auth/trocar-senha', 'POST', { senhaAtual, novaSenha }),
    onSuccess: (nova) => {
      sessao.definir(nova);
      navegar('/', { replace: true });
    },
  });

  const naoConfere = confirmacao.length > 0 && confirmacao !== novaSenha;

  return (
    <div className="max-w-sm">
      <h1 className="text-2xl font-semibold">Trocar senha</h1>
      {obrigatoria && (
        <p className="mt-2 rounded border border-aviso-borda bg-aviso-fundo px-3 py-2 text-sm text-aviso">
          Defina uma senha pessoal antes de usar o sistema.
        </p>
      )}
      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          trocar.mutate();
        }}
      >
        <Campo label="Senha atual" type="password" value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} autoComplete="current-password" />
        <Campo label="Nova senha (mínimo 8 caracteres)" type="password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} autoComplete="new-password" />
        <Campo
          label="Repita a nova senha"
          type="password"
          value={confirmacao}
          onChange={(e) => setConfirmacao(e.target.value)}
          erro={naoConfere ? 'As senhas não conferem' : undefined}
          autoComplete="new-password"
        />
        <MensagemErro erro={trocar.error} />
        <Botao disabled={!senhaAtual || novaSenha.length < 8 || novaSenha !== confirmacao || trocar.isPending}>
          Salvar nova senha
        </Botao>
      </form>
    </div>
  );
}
