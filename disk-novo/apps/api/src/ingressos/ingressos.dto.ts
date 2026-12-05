import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginacaoDto } from '../common/paginacao';
import { PagamentoVendaDto, TitularDto } from '../vendas/vendas.dto';

export class ItemCortesiaDto {
  @Type(() => Number) @IsInt() areaId: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(500) quantidade: number;
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => TitularDto) titulares?: TitularDto[];
}

export class CortesiaDto {
  @Type(() => Number) @IsInt() eventoId: number;
  /** Ponto de venda que aparece no pedido; sem ele, o primeiro ponto físico do evento. */
  @IsOptional() @Type(() => Number) @IsInt() pontoVendaId?: number;
  @IsString() @MinLength(3, { message: 'Diga para quem é a cortesia' }) @MaxLength(150) destinatario: string;
  @IsOptional() @IsString() @MaxLength(500) motivo?: string;
  @IsArray() @ArrayMinSize(1, { message: 'Escolha pelo menos uma área' }) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ItemCortesiaDto)
  itens: ItemCortesiaDto[];
}

export class ItemPromotorDto extends ItemCortesiaDto {
  @Type(() => Number) @IsInt() modalidadeId: number;
}

export class PromotorDto {
  @Type(() => Number) @IsInt() eventoId: number;
  @IsOptional() @Type(() => Number) @IsInt() pontoVendaId?: number;
  @IsString() @MinLength(3, { message: 'Informe o nome do promotor' }) @MaxLength(150) destinatario: string;
  @IsArray() @ArrayMinSize(1, { message: 'Escolha pelo menos uma área' }) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => ItemPromotorDto)
  itens: ItemPromotorDto[];
}

export class LotesDto extends PaginacaoDto {
  @IsIn(['CORTESIA', 'PROMOTOR']) tipo: 'CORTESIA' | 'PROMOTOR';
  @IsOptional() @Type(() => Number) @IsInt() eventoId?: number;
  /** Nome de quem recebeu (cortesia) ou do promotor. */
  @IsOptional() @IsString() @MaxLength(150) busca?: string;
}

export class DevolverDto {
  @IsArray() @ArrayMinSize(1, { message: 'Selecione os tickets devolvidos' }) @ArrayMaxSize(1000) @Type(() => Number) @IsInt({ each: true })
  ingressos: number[];
}

export class ReceberDto {
  @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => PagamentoVendaDto) pagamentos: PagamentoVendaDto[];
}

export class CancelarCortesiaDto {
  @IsString() @MinLength(5, { message: 'Explique o motivo (mínimo 5 letras)' }) @MaxLength(500) motivo: string;
}

// ---------- portaria ----------

export class LerDto {
  /** Conteúdo do QR (DI1.<código>.<assinatura>) ou o código digitado. */
  @IsString() @MinLength(1) @MaxLength(200) conteudo: string;
}

export class LeituraOfflineDto extends LerDto {
  @IsDateString() lidoEm: string;
}

export class SincronizarDto {
  @IsArray() @ArrayMaxSize(5000) @ValidateNested({ each: true }) @Type(() => LeituraOfflineDto) leituras: LeituraOfflineDto[];
}

export class DesfazerDto {
  @IsString() @MinLength(5, { message: 'Explique o motivo (mínimo 5 letras)' }) @MaxLength(500) motivo: string;
}

