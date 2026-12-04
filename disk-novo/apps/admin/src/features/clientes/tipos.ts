import type { StatusCliente, OrigemCliente } from '@disk/shared';

export interface Endereco {
  id?: number;
  rua: string;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  uf: string;
  cep: string | null;
  referencia: string | null;
  principal: boolean;
}

export interface Comentario {
  id: number;
  texto: string;
  criadoEm: string;
  usuario: { id: number; nome: string };
}

export interface Cliente {
  id: number;
  codigoLegado: number | null;
  nome: string;
  cpf: string | null;
  rg: string | null;
  nascimento: string | null;
  email: string | null;
  telResidencial: string | null;
  celular: string | null;
  status: StatusCliente;
  origem: OrigemCliente;
  aceitaEmail: boolean;
  aceitaWhatsapp: boolean;
  aceitaSms: boolean;
  consentimentoEm: string | null;
  criadoEm: string;
  enderecos: Endereco[];
  comentarios: Comentario[];
}

export const enderecoVazio = (principal = false): Endereco => ({
  rua: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  cep: '',
  referencia: '',
  principal,
});
