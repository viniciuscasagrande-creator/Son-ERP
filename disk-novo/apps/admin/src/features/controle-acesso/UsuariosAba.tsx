import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, enviar, type Pagina } from '../../lib/api';
import { Botao, Campo, dataHora, MensagemErro, Modal, Selecao } from '../../components/ui';
import { TipoUsuarioRotulo, type TipoUsuario } from '@disk/shared';
import { useCadastro } from '../eventos/useCadastro';
import type { Perfil, Usuario } from './tipos';

export function UsuariosAba() {
  const [busca, setBusca] = useState('');
  const [filtroAtivo, setFiltroAtivo] = useState('true');
  const [editando, setEditando] = useState<Usuario | 'novo' | null>(null);
  const [redefinindo, setRedefinindo] = useState<Usuario | null>(null);

  const usuarios = useQuery({
    queryKey: ['usuarios', busca, filtroAtivo],
    queryFn: () =>
      api<Pagina<Usuario>>(
        `/usuarios?${new URLSearchParams({ busca, ativo: filtroAtivo, pageSize: '200' })}`,
      ),
  });

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-72">
          <Campo label="Buscar (nome, login, e-mail)" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="w-40">
          <Selecao label="Situação" value={filtroAtivo} onChange={(e) => setFiltroAtivo(e.target.value)}>
            <option value="true">Ativos</option>
            <option value="false">Inativos</option>
            <option value="">Todos</option>
          </Selecao>
        </div>
        <Botao className="ml-auto" onClick={() => setEditando('novo')}>
          Novo usuário
        </Botao>
      </div>

      <MensagemErro erro={usuarios.error} />

      <div className="mt-4 overflow-x-auto rounded border bg-superficie">
        <table className="w-full text-left text-sm">
          <thead className="bg-realce text-suave">
            <tr>
              {['Nome', 'Login', 'E-mail', 'Perfil', 'Tipo', 'Situação', 'Último acesso', ''].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {usuarios.data?.itens.map((u) => (
              <tr key={u.id} className="border-t hover:bg-realce">
                <td className="px-3 py-2">{u.nome}</td>
                <td className="px-3 py-2">{u.login}</td>
                <td className="px-3 py-2">{u.email}</td>
                <td className="px-3 py-2">{u.perfil.nome}</td>
                <td className="px-3 py-2">{u.tipo === 'PRODUTOR' ? `Produtor · ${u.produtor?.nomeFantasia ?? ''}` : TipoUsuarioRotulo.INTERNO}</td>
                <td className="px-3 py-2">
                  {u.ativo ? 'Ativo' : <span className="text-fraco">Inativo</span>}
                  {u.ativo && u.trocarSenha && (
                    <span className="ml-2 rounded bg-aviso-fundo px-1.5 py-0.5 text-xs text-aviso">senha provisória</span>
                  )}
                </td>
                <td className="px-3 py-2">{dataHora(u.ultimoAcesso)}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button className="text-suave hover:underline" onClick={() => setEditando(u)}>Editar</button>
                  <button className="ml-3 text-suave hover:underline" onClick={() => setRedefinindo(u)}>Redefinir senha</button>
                </td>
              </tr>
            ))}
            {usuarios.data?.itens.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-suave">Nenhum usuário.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {editando && <FormUsuario usuario={editando === 'novo' ? null : editando} aoFechar={() => setEditando(null)} />}
      {redefinindo && <FormRedefinirSenha usuario={redefinindo} aoFechar={() => setRedefinindo(null)} />}
    </div>
  );
}

function FormUsuario({ usuario, aoFechar }: { usuario: Usuario | null; aoFechar: () => void }) {
  const qc = useQueryClient();
  const perfis = useQuery({ queryKey: ['perfis'], queryFn: () => api<Perfil[]>('/perfis') });
  const produtores = useCadastro('/produtores');
  const [form, setForm] = useState({
    nome: usuario?.nome ?? '',
    login: usuario?.login ?? '',
    email: usuario?.email ?? '',
    perfilId: usuario?.perfilId ?? 0,
    ativo: usuario?.ativo ?? true,
    senha: '',
    tipo: (usuario?.tipo ?? 'INTERNO') as TipoUsuario,
    produtorId: usuario?.produtorId ?? 0,
  });
  const acesso = { tipo: form.tipo, produtorId: form.tipo === 'PRODUTOR' ? form.produtorId : null };

  const salvar = useMutation({
    mutationFn: () =>
      usuario
        ? enviar(`/usuarios/${usuario.id}`, 'PATCH', {
            nome: form.nome,
            email: form.email || null,
            perfilId: form.perfilId,
            ativo: form.ativo,
            ...acesso,
          })
        : enviar('/usuarios', 'POST', {
            nome: form.nome,
            login: form.login,
            email: form.email || undefined,
            perfilId: form.perfilId,
            senha: form.senha,
            ...acesso,
          }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      qc.invalidateQueries({ queryKey: ['perfis'] });
      aoFechar();
    },
  });

  return (
    <Modal titulo={usuario ? `Editar ${usuario.nome}` : 'Novo usuário'} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate();
        }}
      >
        <Campo label="Nome" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} autoFocus />
        <Campo
          label="Login"
          value={form.login}
          disabled={!!usuario}
          onChange={(e) => setForm({ ...form, login: e.target.value.toLowerCase().trim() })}
        />
        <Campo label="E-mail" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Selecao label="Perfil" value={form.perfilId} onChange={(e) => setForm({ ...form, perfilId: Number(e.target.value) })}>
          <option value={0} disabled>Selecione...</option>
          {perfis.data?.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </Selecao>
        <Selecao label="Tipo de acesso" value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoUsuario })}>
          {Object.entries(TipoUsuarioRotulo).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </Selecao>
        {form.tipo === 'PRODUTOR' && (
          <>
            <Selecao label="Produtor" value={form.produtorId} onChange={(e) => setForm({ ...form, produtorId: Number(e.target.value) })}>
              <option value={0} disabled>Selecione...</option>
              {produtores.data?.map((p) => <option key={p.id} value={p.id}>{String(p.nomeFantasia)}</option>)}
            </Selecao>
            <p className="text-xs text-suave">
              O usuário de produtor só enxerga os eventos em que for responsável (aba Produtores do evento)
              e não altera o cadastro do evento.
            </p>
          </>
        )}
        {usuario ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
            Ativo (desmarcar encerra as sessões abertas do usuário)
          </label>
        ) : (
          <Campo
            label="Senha provisória (o usuário troca no 1º acesso)"
            type="password"
            value={form.senha}
            onChange={(e) => setForm({ ...form, senha: e.target.value })}
            autoComplete="new-password"
          />
        )}
        <MensagemErro erro={salvar.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={!form.nome || !form.perfilId || (form.tipo === 'PRODUTOR' && !form.produtorId) || (!usuario && (!form.login || form.senha.length < 8)) || salvar.isPending}>
            Salvar
          </Botao>
        </div>
      </form>
    </Modal>
  );
}

function FormRedefinirSenha({ usuario, aoFechar }: { usuario: Usuario; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [senha, setSenha] = useState('');
  const redefinir = useMutation({
    mutationFn: () => enviar(`/usuarios/${usuario.id}/redefinir-senha`, 'POST', { senha }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      aoFechar();
    },
  });

  return (
    <Modal titulo={`Redefinir senha de ${usuario.nome}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          redefinir.mutate();
        }}
      >
        <p className="text-sm text-suave">
          O usuário será desconectado e precisará trocar esta senha provisória no próximo acesso.
        </p>
        <Campo label="Senha provisória" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoFocus autoComplete="new-password" />
        <MensagemErro erro={redefinir.error} />
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="secundario" onClick={aoFechar}>Cancelar</Botao>
          <Botao disabled={senha.length < 8 || redefinir.isPending}>Redefinir</Botao>
        </div>
      </form>
    </Modal>
  );
}
