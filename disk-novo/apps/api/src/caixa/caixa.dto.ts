import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginacaoDto } from '../common/paginacao';

const centavos = { message: 'Valor em centavos' };

export class AbrirCaixaDto {
  @Type(() => Number) @IsInt() pontoVendaId: number;
  @Type(() => Number) @IsInt(centavos) @Min(0) @Max(100_000_00) valorInicial: number;
}

export class MovimentoDto {
  @IsIn(['SANGRIA', 'SUPRIMENTO']) tipo: 'SANGRIA' | 'SUPRIMENTO';
  @Type(() => Number) @IsInt(centavos) @Min(1, { message: 'Informe o valor' }) @Max(100_000_00) valor: number;
  @IsOptional() @IsString() @MaxLength(300) descricao?: string;
}

export class FecharCaixaDto {
  /** Dinheiro contado na gaveta. */
  @Type(() => Number) @IsInt(centavos) @Min(0) @Max(100_000_000) valorContado: number;
  @IsOptional() @IsString() @MaxLength(1000) observacao?: string;
}

export class PesquisarCaixasDto extends PaginacaoDto {
  @IsOptional() @Type(() => Number) @IsInt() usuarioId?: number;
  @IsOptional() @IsIn(['ABERTO', 'FECHADO']) status?: 'ABERTO' | 'FECHADO';
}
