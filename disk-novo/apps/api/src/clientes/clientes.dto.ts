import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { StatusCliente } from '@disk/shared';
import { PaginacaoDto } from '../common/paginacao';

const vazioOuNulo = (_: object, v: unknown) => v !== null && v !== '' && v !== undefined;

export class PesquisarClientesDto extends PaginacaoDto {
  @IsOptional() @IsString() codigo?: string;
  @IsOptional() @IsString() documento?: string;
  @IsOptional() @IsString() nome?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() telefone?: string;
  @IsOptional() @IsString() rg?: string;
  @IsOptional() @IsIn(Object.values(StatusCliente)) status?: StatusCliente;
}

export class EnderecoDto {
  /** Presente quando é um endereço que já existe (edição). */
  @IsOptional() @Type(() => Number) @IsInt() id?: number;
  @IsString() @MinLength(1, { message: 'Informe a rua' }) rua: string;
  @IsOptional() @IsString() numero?: string | null;
  @IsOptional() @IsString() complemento?: string | null;
  @IsOptional() @IsString() bairro?: string | null;
  @IsString() @MinLength(1, { message: 'Informe a cidade' }) cidade: string;
  @IsString() @Length(2, 2, { message: 'UF precisa ter 2 letras' }) uf: string;
  @IsOptional() @IsString() cep?: string | null;
  @IsOptional() @IsString() referencia?: string | null;
  @IsOptional() @IsBoolean() principal?: boolean;
}

/** Campos comuns a criar e editar. Strings vazias viram null no serviço. */
class DadosClienteDto {
  @IsOptional() @IsString() cpf?: string | null;
  @IsOptional() @IsString() rg?: string | null;
  @IsOptional() @ValidateIf(vazioOuNulo) @IsDateString({}, { message: 'Data de nascimento inválida' })
  nascimento?: string | null;
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @ValidateIf(vazioOuNulo)
  @IsEmail({}, { message: 'E-mail inválido' })
  email?: string | null;
  @IsOptional() @IsString() telResidencial?: string | null;
  @IsOptional() @IsString() celular?: string | null;
  @IsOptional() @IsIn(Object.values(StatusCliente)) status?: StatusCliente;
  @IsOptional() @IsBoolean() aceitaEmail?: boolean;
  @IsOptional() @IsBoolean() aceitaWhatsapp?: boolean;
  @IsOptional() @IsBoolean() aceitaSms?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EnderecoDto)
  enderecos?: EnderecoDto[];
}

export class CriarClienteDto extends DadosClienteDto {
  @IsString() @MinLength(3, { message: 'O nome precisa ter pelo menos 3 letras' }) nome: string;
}

/** Edição parcial. Se `enderecos` vier, a lista enviada passa a ser a lista do cliente. */
export class AtualizarClienteDto extends DadosClienteDto {
  @IsOptional() @IsString() @MinLength(3, { message: 'O nome precisa ter pelo menos 3 letras' })
  nome?: string;
}

export class ComentarioDto {
  @IsString()
  @MinLength(1, { message: 'Escreva o comentário' })
  @MaxLength(2000, { message: 'Comentário muito longo (máximo 2000 caracteres)' })
  texto: string;
}
