import type { TipoUsuario } from '@disk/shared';

export interface Perfil {
  id: number;
  nome: string;
  permissoes: string[];
  _count?: { usuarios: number };
}

export interface Usuario {
  id: number;
  nome: string;
  login: string;
  email: string | null;
  ativo: boolean;
  trocarSenha: boolean;
  ultimoAcesso: string | null;
  perfilId: number;
  perfil: { id: number; nome: string };
  tipo: TipoUsuario;
  produtorId: number | null;
  produtor: { id: number; nomeFantasia: string } | null;
  criadoEm: string;
}

export interface PermissaoDisponivel {
  chave: string;
  grupo: string;
  descricao: string;
}

export interface LinhaLog {
  id: string;
  usuarioId: number | null;
  usuarioNome: string | null;
  acao: string;
  entidade: string;
  entidadeId: string;
  campo: string | null;
  valorAntes: string | null;
  valorDepois: string | null;
  ip: string | null;
  criadoEm: string;
}
