import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaginacaoDto } from '../common/paginacao';

const PERCENTUAL = { message: 'Percentual entre 0% e 100%' };

export class EventosFinanceiroDto extends PaginacaoDto {
  @IsOptional() @IsString() @MaxLength(100) busca?: string;
  /** ABERTO = sem fechamento ativo; FECHADO = com fechamento ativo. */
  @IsOptional() @IsIn(['TODOS', 'ABERTO', 'FECHADO']) situacao?: 'TODOS' | 'ABERTO' | 'FECHADO';
}

export class ConfigBorderoDto {
  @Type(() => Number) @IsInt() @Min(0, PERCENTUAL) @Max(10000, PERCENTUAL) issPercentual: number;
  @Type(() => Number) @IsInt() @Min(0, PERCENTUAL) @Max(10000, PERCENTUAL) taxaCredito: number;
  @Type(() => Number) @IsInt() @Min(0, PERCENTUAL) @Max(10000, PERCENTUAL) taxaDebito: number;
  @Type(() => Number) @IsInt() @Min(0, PERCENTUAL) @Max(10000, PERCENTUAL) taxaPix: number;
  @IsOptional() @IsString() @MaxLength(1000) observacoes?: string;
}

export class DespesaDto {
  @IsString() @MinLength(2, { message: 'Descreva a despesa' }) @MaxLength(200) descricao: string;
  @IsString() @MinLength(2, { message: 'Informe a categoria' }) @MaxLength(60) categoria: string;
  @Type(() => Number) @IsInt() @Min(1, { message: 'Informe o valor' }) @Max(1_000_000_000) valor: number;
  @IsDateString({}, { message: 'Data inválida' }) data: string;
  @IsOptional() @IsString() @MaxLength(500) observacao?: string;
}

export class ReabrirDto {
  @IsString() @MinLength(5, { message: 'Diga por que o fechamento está sendo reaberto' }) @MaxLength(500) motivo: string;
}

export class RepasseDto {
  /** Sem ele, o produtor principal do evento. */
  @IsOptional() @Type(() => Number) @IsInt() produtorId?: number;
  @Type(() => Number) @IsInt() @Min(1, { message: 'Informe o valor' }) @Max(1_000_000_000) valor: number;
  @IsIn(['PIX', 'TED', 'DINHEIRO', 'OUTRO']) forma: 'PIX' | 'TED' | 'DINHEIRO' | 'OUTRO';
  @IsDateString({}, { message: 'Data inválida' }) pagoEm: string;
  @IsOptional() @IsString() @MaxLength(200) comprovante?: string;
  @IsOptional() @IsString() @MaxLength(500) observacao?: string;
}

export class CancelarRepasseDto {
  @IsString() @MinLength(5, { message: 'Diga por que o repasse está sendo cancelado' }) @MaxLength(500) motivo: string;
}
