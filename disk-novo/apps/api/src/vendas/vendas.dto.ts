import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PaginacaoDto } from '../common/paginacao';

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

const STATUS_PEDIDO = ['AGUARDANDO_PAGAMENTO', 'PAGO', 'CANCELADO_CLIENTE', 'CANCELADO_EMPRESA', 'ESTORNADO', 'EXPIRADO'] as const;

/** Filtros da Pesquisa de Vendas (os mesmos do Sige). */
export class PesquisarPedidosDto extends PaginacaoDto {
  /** Código do pedido ou de um ingresso dele. */
  @IsOptional() @IsString() @MaxLength(20) codigo?: string;
  /** Nome ou CPF do cliente. */
  @IsOptional() @IsString() @MaxLength(150) cliente?: string;
  @IsOptional() @IsString() @MaxLength(150) email?: string;
  @IsOptional() @Type(() => Number) @IsInt() formaPagamentoId?: number;
  @IsOptional() @Type(() => Number) @IsInt() modoEntregaId?: number;
  @IsOptional() @IsIn([...STATUS_PEDIDO, 'CANCELADOS']) status?: (typeof STATUS_PEDIDO)[number] | 'CANCELADOS';
  @IsOptional() @Type(() => Number) @IsInt() eventoId?: number;
  @IsOptional() @Type(() => Number) @IsInt() vendedorId?: number;
  @IsOptional() @Type(() => Number) @IsInt() pontoVendaId?: number;
  @IsOptional() @IsIn(['PENDENTE', 'PAGO', 'ESTORNADO', 'RECUSADO', 'CANCELADO']) statusPagamento?: 'PENDENTE' | 'PAGO' | 'ESTORNADO' | 'RECUSADO' | 'CANCELADO';
  /** Código da transação do gateway ou autorização (NSU) da maquininha. */
  @IsOptional() @IsString() @MaxLength(100) transacao?: string;
  @IsOptional() @IsDateString() de?: string;
  @IsOptional() @IsDateString() ate?: string;
  /** Sem filtro, só vendas (cortesias e promotor ficam no menu Ticket); buscando por código, todos. */
  @IsOptional() @IsIn(['VENDA', 'CORTESIA', 'PROMOTOR', 'TODOS']) tipo?: 'VENDA' | 'CORTESIA' | 'PROMOTOR' | 'TODOS';
}

export class CancelarPedidoDto {
  @IsIn(['CLIENTE', 'EMPRESA'], { message: 'Diga se o cancelamento é pelo cliente ou pela empresa' }) origem: 'CLIENTE' | 'EMPRESA';
  @IsString() @MinLength(5, { message: 'Explique o motivo (mínimo 5 letras)' }) @MaxLength(500) motivo: string;
}

export class LoteDto {
  @IsArray() @ArrayMinSize(1, { message: 'Selecione pelo menos um pedido' }) @ArrayMaxSize(50, { message: 'No máximo 50 pedidos por vez' })
  @Type(() => Number) @IsInt({ each: true })
  pedidos: number[];
}
