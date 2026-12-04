import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class TitularDto {
  @IsOptional() @IsString() @MaxLength(150) nome?: string;
  @IsOptional() @IsString() @MaxLength(14) cpf?: string;
}

export class ItemVendaDto {
  @Type(() => Number) @IsInt() areaId: number;
  @Type(() => Number) @IsInt() modalidadeId: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) quantidade: number;
  /** Um por ingresso; obrigatório (com nome) nas áreas nominais. */
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TitularDto) titulares?: TitularDto[];
}

export class PagamentoVendaDto {
  @Type(() => Number) @IsInt() formaPagamentoId: number;
  @Type(() => Number) @IsInt({ message: 'Valor em centavos' }) @Min(1) valor: number;
  /** Dinheiro: quanto o cliente entregou (para o troco). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) valorRecebido?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(24) parcelas?: number;
  @IsOptional() @IsString() @MaxLength(40) autorizacao?: string;
}

export class VenderDto {
  @Type(() => Number) @IsInt() eventoId: number;
  @IsOptional() @Type(() => Number) @IsInt() clienteId?: number;
  @IsArray() @ArrayMinSize(1, { message: 'Adicione pelo menos um ingresso' }) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ItemVendaDto)
  itens: ItemVendaDto[];
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PagamentoVendaDto) pagamentos: PagamentoVendaDto[];
}

export class ImpressaoDto {
  /** Vazio = todos os ingressos válidos do pedido. */
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) ingressos?: number[];
}
