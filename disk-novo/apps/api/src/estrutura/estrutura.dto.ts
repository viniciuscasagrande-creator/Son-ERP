import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { TipoTaxa } from '@disk/shared';

export class CriarAreaDto {
  @IsString() @MinLength(1) @MaxLength(120) nome: string;
  @IsOptional() @Type(() => Number) @IsInt() paiId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) quantidadeInicial?: number;
  @IsOptional() @IsString() @MaxLength(500) descricao?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^#[0-9a-f]{6}$/i, { message: 'Cor no formato #rrggbb' }) cor?: string | null;
  @IsOptional() @IsBoolean() bloqueada?: boolean;
  @IsOptional() @IsBoolean() nominal?: boolean;
}

export class PrecoDto {
  @Type(() => Number) @IsInt() modalidadeId: number;
  @Type(() => Number) @IsInt({ message: 'Preço em centavos' }) @Min(0, { message: 'Preço não pode ser negativo' }) @Max(100_000_00) valor: number;
}

export class TaxaDto {
  @Type(() => Number) @IsInt() pontoVendaId: number;
  @IsIn(Object.values(TipoTaxa)) tipo: TipoTaxa;
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_00) valor: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(10000, { message: 'Comissão até 100%' }) comissao: number;
}

export class AtualizarAreaDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) nome?: string;
  /** null = vira área de primeiro nível. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() paiId?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) quantidadeInicial?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(500) descricao?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null && v !== '') @Matches(/^#[0-9a-f]{6}$/i, { message: 'Cor no formato #rrggbb' }) cor?: string | null;
  @IsOptional() @IsBoolean() bloqueada?: boolean;
  @IsOptional() @IsBoolean() nominal?: boolean;

  /** Lista completa de preços da área (substitui a atual). */
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PrecoDto) precos?: PrecoDto[];

  /** Lista completa das taxas próprias da área (substitui a atual; vazia = herda da área de cima). */
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TaxaDto) taxas?: TaxaDto[];
}

export class OrdemAreasDto {
  @IsArray() @Type(() => Number) @IsInt({ each: true }) ids: number[];
}

export class ItemVendaRapidaDto {
  @Type(() => Number) @IsInt() areaId: number;
  @Type(() => Number) @IsInt() modalidadeId: number;
}

export class VendaRapidaDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => ItemVendaRapidaDto) itens: ItemVendaRapidaDto[];
}

export class TabelaPrecosDto {
  @Type(() => Number) @IsInt() pontoVendaId: number;
}
