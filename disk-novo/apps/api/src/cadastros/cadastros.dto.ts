import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import {
  TipoConta,
  TipoFormaPagamento,
  TipoModalidade,
  TipoModoEntrega,
  TipoPontoVenda,
  UFS,
} from '@disk/shared';
import { PaginacaoDto } from '../common/paginacao';

const preenchido = (_: object, v: unknown) => v !== null && v !== '' && v !== undefined;
const maiusculas = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class PesquisarCadastroDto extends PaginacaoDto {
  /** Procura no nome (e no documento, no caso de produtores) ou pelo código. */
  @IsOptional() @IsString() busca?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined || value === '' ? undefined : value === 'true'))
  @IsBoolean()
  ativo?: boolean;
}

/** Campos presentes em todos os cadastros. Salvar usa PUT: o formulário envia o registro inteiro. */
class CadastroBaseDto {
  @IsOptional() @IsBoolean() ativo?: boolean;
}

class NomeDto extends CadastroBaseDto {
  @IsString() @MinLength(2, { message: 'Informe o nome' }) @MaxLength(100) nome: string;
}

/** Número opcional: '' e null viram null (Type(() => Number) transformaria '' em 0). */
const numeroOuNulo = ({ value }: { value: unknown }) =>
  value === '' || value === null || value === undefined ? null : Number(value);

export class LocalDto extends NomeDto {
  @IsOptional() @IsString() rua?: string | null;
  @IsOptional() @IsString() numero?: string | null;
  @IsOptional() @IsString() complemento?: string | null;
  @IsOptional() @IsString() bairro?: string | null;
  @IsString() @MinLength(2, { message: 'Informe a cidade' }) cidade: string;
  @Transform(maiusculas) @IsIn(UFS, { message: 'UF inválida' }) uf: string;
  @IsOptional() @IsString() cep?: string | null;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() @Min(0, { message: 'Capacidade inválida' })
  capacidade?: number | null;
  @IsOptional() @IsString() telefone?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) observacoes?: string | null;
}

export class ProdutorDto extends CadastroBaseDto {
  @IsString() @MinLength(2, { message: 'Informe a razão social' }) razaoSocial: string;
  @IsString() @MinLength(2, { message: 'Informe o nome fantasia' }) nomeFantasia: string;
  @IsOptional() @Transform(maiusculas) @IsString() @MaxLength(15) sigla?: string | null;
  @IsOptional() @IsString() documento?: string | null;
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf(preenchido)
  @IsEmail({}, { message: 'E-mail inválido' })
  email?: string | null;
  @IsOptional() @IsString() telefone?: string | null;
  @IsOptional() @IsString() banco?: string | null;
  @IsOptional() @IsString() agencia?: string | null;
  @IsOptional() @IsString() conta?: string | null;
  @IsOptional() @ValidateIf(preenchido) @IsIn(Object.values(TipoConta)) tipoConta?: TipoConta | null;
  @IsOptional() @IsString() chavePix?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) observacoes?: string | null;
}

export class PontoVendaDto extends NomeDto {
  @IsIn(Object.values(TipoPontoVenda), { message: 'Tipo inválido' }) tipo: TipoPontoVenda;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() localId?: number | null;
  @IsOptional() @IsString() cidade?: string | null;
  @IsOptional() @ValidateIf(preenchido) @Transform(maiusculas) @IsIn(UFS, { message: 'UF inválida' })
  uf?: string | null;
}

export class FormaPagamentoDto extends NomeDto {
  @IsIn(Object.values(TipoFormaPagamento), { message: 'Tipo inválido' }) tipo: TipoFormaPagamento;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9999) ordem?: number;
}

export class ModoEntregaDto extends NomeDto {
  @IsIn(Object.values(TipoModoEntrega), { message: 'Tipo inválido' }) tipo: TipoModoEntrega;
  @IsOptional() @IsBoolean() exigeEndereco?: boolean;
  @IsOptional() @IsString() @MaxLength(2000) instrucoes?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9999) ordem?: number;
}

export class GeneroDto extends NomeDto {}

export class GrupoEventoDto extends NomeDto {}

export class ModalidadeDto extends NomeDto {
  @IsIn(Object.values(TipoModalidade), { message: 'Tipo inválido' }) tipo: TipoModalidade;
  @Type(() => Number)
  @IsInt()
  @Min(0, { message: 'Percentual do preço entre 0 e 100' })
  @Max(100, { message: 'Percentual do preço entre 0 e 100' })
  percentualPreco: number;
  @IsOptional()
  @Transform(numeroOuNulo)
  @ValidateIf(preenchido)
  @IsInt()
  @Min(1, { message: 'Cota máxima entre 1 e 100' })
  @Max(100, { message: 'Cota máxima entre 1 e 100' })
  percentualMaximo?: number | null;
  @IsOptional() @IsString() @MaxLength(200) documentoExigido?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9999) ordem?: number;
}

