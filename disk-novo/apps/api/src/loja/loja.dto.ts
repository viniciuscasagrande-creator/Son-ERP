import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';
import { ItemVendaDto } from '../vendas/vendas.dto';

export class CadastroClienteSiteDto {
  @IsString() @MinLength(3, { message: 'Informe o nome completo' }) @MaxLength(150) nome: string;
  @IsString() @MaxLength(14) cpf: string;
  @IsEmail({}, { message: 'E-mail inválido' }) @MaxLength(150) email: string;
  @IsString() @MinLength(10, { message: 'Informe o celular com DDD' }) @MaxLength(20) celular: string;
  @IsString() @MinLength(8, { message: 'A senha precisa de pelo menos 8 caracteres' }) @MaxLength(72) senha: string;
  @IsOptional() @IsBoolean() aceitaEmail?: boolean;
  @IsOptional() @IsBoolean() aceitaWhatsapp?: boolean;
}

export class LoginClienteDto {
  /** E-mail ou CPF. */
  @IsString() @MinLength(3) @MaxLength(150) login: string;
  @IsString() @MinLength(1) @MaxLength(72) senha: string;
}

export class PesquisarVitrineDto {
  @IsOptional() @IsString() @MaxLength(100) busca?: string;
  @IsOptional() @IsString() @MaxLength(100) cidade?: string;
  @IsOptional() @Type(() => Number) @IsInt() generoId?: number;
}

export class CheckoutDto {
  @Type(() => Number) @IsInt() eventoId: number;
  @IsArray() @ArrayMinSize(1, { message: 'Escolha pelo menos um ingresso' }) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => ItemVendaDto)
  itens: ItemVendaDto[];
  @Type(() => Number) @IsInt({ message: 'Escolha como receber os ingressos' }) modoEntregaId: number;
  @Type(() => Number) @IsInt({ message: 'Escolha a forma de pagamento' }) formaPagamentoId: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) parcelas?: number;
  /** Cartão: token criado no navegador pelo script do gateway. */
  @IsOptional() @IsString() @MaxLength(200) cartaoToken?: string;
}

export class AvisoSimuladoDto {
  @IsIn(['PAGO', 'RECUSADO', 'CANCELADO']) status: 'PAGO' | 'RECUSADO' | 'CANCELADO';
}
