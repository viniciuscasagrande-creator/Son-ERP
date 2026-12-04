import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ClassificacoesEtarias,
  FormaVenda,
  StatusDocumento,
  StatusEvento,
  TipoImagemEvento,
  TipoModalidade,
  todasPermissoesEvento,
} from '@disk/shared';
import { PaginacaoDto } from '../common/paginacao';

const preenchido = (_: object, v: unknown) => v !== null && v !== '' && v !== undefined;
/** '' e null viram null; números em texto viram número. */
const numeroOuNulo = ({ value }: { value: unknown }) =>
  value === '' || value === null || value === undefined ? null : Number(value);
const dataOuNulo = ({ value }: { value: unknown }) => (value === '' ? null : value);

export class PesquisarEventosDto extends PaginacaoDto {
  @IsOptional() @IsString() codigo?: string;
  @IsOptional() @IsString() nome?: string;
  @IsOptional() @Type(() => Number) @IsInt() localId?: number;
  @IsOptional() @IsString() cidade?: string;
  @IsOptional() @IsIn(Object.values(StatusEvento)) status?: StatusEvento;
  /** Período da data do show (AAAA-MM-DD), inclusive. */
  @IsOptional() @IsDateString({}, { message: 'Data inicial inválida' }) de?: string;
  @IsOptional() @IsDateString({}, { message: 'Data final inválida' }) ate?: string;
}

export class CriarEventoDto {
  @IsString() @MinLength(3, { message: 'O nome precisa ter pelo menos 3 letras' }) @MaxLength(150) nome: string;
  @Type(() => Number) @IsInt({ message: 'Escolha o local' }) localId: number;
  @IsDateString({}, { message: 'Data do show inválida' }) dataShow: string;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() grupoId?: number | null;
}

export class EventoModalidadeDto {
  /** Presente quando a modalidade já existe no evento. */
  @IsOptional() @Type(() => Number) @IsInt() id?: number;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() modalidadeModeloId?: number | null;
  @IsString() @MinLength(2, { message: 'Informe o nome da modalidade' }) @MaxLength(100) nome: string;
  @IsIn(Object.values(TipoModalidade), { message: 'Tipo de modalidade inválido' }) tipo: TipoModalidade;
  @Type(() => Number) @IsInt() @Min(0) @Max(100) percentualPreco: number;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() @Min(1) @Max(100)
  percentualMaximo?: number | null;
  @IsOptional() @IsBoolean() taxaPorDentro?: boolean;
  @IsOptional() @IsBoolean() habilitada?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) ordem?: number;
}

/** Item de lista com data limite opcional (formas de pagamento e modos de entrega). */
export class ItemComDataLimiteDto {
  @Type(() => Number) @IsInt() id: number;
  @IsOptional() @Transform(dataOuNulo) @ValidateIf(preenchido) @IsDateString({}, { message: 'Data limite inválida' })
  dataLimite?: string | null;
}

export class EventoResponsavelDto {
  @Type(() => Number) @IsInt() usuarioId: number;
  @IsArray() @IsIn(todasPermissoesEvento, { each: true, message: 'Permissão por evento desconhecida' }) permissoes: string[];
}

export class EventoProdutorDto {
  @Type(() => Number) @IsInt() id: number;
  @IsOptional() @IsBoolean() principal?: boolean;
}

/**
 * Edição parcial: cada aba do painel manda só os campos dela.
 * Listas enviadas substituem as do evento; listas ausentes ficam como estão.
 */
export class AtualizarEventoDto {
  @IsOptional() @IsString() @MinLength(3, { message: 'O nome precisa ter pelo menos 3 letras' }) @MaxLength(150)
  nome?: string;
  @IsOptional() @IsString() slug?: string;
  @IsOptional() @IsIn(Object.values(StatusEvento), { message: 'Status inválido' }) status?: StatusEvento;
  @IsOptional() @Type(() => Number) @IsInt() localId?: number;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() grupoId?: number | null;
  @IsOptional() @IsIn(Object.values(FormaVenda)) formaVenda?: FormaVenda;
  @IsOptional() @IsDateString({}, { message: 'Data do show inválida' }) dataShow?: string;
  @IsOptional() @Transform(dataOuNulo) @ValidateIf(preenchido) @IsDateString({}, { message: 'Abertura da casa inválida' })
  aberturaCasa?: string | null;
  @IsOptional() @Transform(dataOuNulo) @ValidateIf(preenchido) @IsDateString({}, { message: 'Início das vendas inválido' })
  inicioVenda?: string | null;
  @IsOptional() @Transform(dataOuNulo) @ValidateIf(preenchido) @IsDateString({}, { message: 'Fim das vendas inválido' })
  fimVenda?: string | null;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() @Min(1, { message: 'Máximo por pedido: pelo menos 1' })
  maxPorPedido?: number | null;
  @IsOptional() @Transform(numeroOuNulo) @ValidateIf(preenchido) @IsInt() @Min(1, { message: 'Máximo por CPF: pelo menos 1' })
  maxPorCpf?: number | null;
  @IsOptional() @Type(() => Number) @IsIn(ClassificacoesEtarias, { message: 'Classificação etária inválida' })
  classificacaoEtaria?: number;
  @IsOptional() @IsBoolean() impressaoPeloSistema?: boolean;
  @IsOptional() @IsString() @MaxLength(100) layoutImpressao?: string | null;

  // Informações
  @IsOptional() @IsString() @MaxLength(100_000) descricao?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) obsInternas?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) avisoVenda?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) politicaEntrega?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) avisoBordero?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) promocao1?: string | null;
  @IsOptional() @IsString() @MaxLength(5000) promocao2?: string | null;

  // Site
  @IsOptional() @IsString() @MaxLength(300) videoUrl?: string | null;
  @IsOptional() @IsBoolean() acessoSomentePorLink?: boolean;
  @IsOptional() @IsBoolean() preVendaAtiva?: boolean;
  @IsOptional() @IsString() @MaxLength(100) preVendaMascara?: string | null;
  @IsOptional() @Transform(dataOuNulo) @ValidateIf(preenchido) @IsDateString({}, { message: 'Fim da pré-venda inválido' })
  preVendaFim?: string | null;

  // Listas
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => EventoModalidadeDto)
  modalidades?: EventoModalidadeDto[];
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) pontosVenda?: number[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ItemComDataLimiteDto)
  formasPagamento?: ItemComDataLimiteDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ItemComDataLimiteDto)
  modosEntrega?: ItemComDataLimiteDto[];
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) generos?: number[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => EventoProdutorDto)
  produtores?: EventoProdutorDto[];

  /** Responsáveis do produtor e suas permissões neste evento (substitui a lista atual). */
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => EventoResponsavelDto)
  responsaveis?: EventoResponsavelDto[];
}

export class TipoImagemDto {
  @IsOptional() @IsIn(Object.values(TipoImagemEvento)) tipo?: TipoImagemEvento;
}

export class AtualizarImagemDto {
  @IsOptional() @IsBoolean() principal?: boolean;
}

export class OrdemImagensDto {
  @IsArray() @Type(() => Number) @IsInt({ each: true }) ids: number[];
}

export class EnviarDocumentoDto {
  @IsOptional() @IsString() @MaxLength(200) nome?: string;
  @IsOptional() @IsString() @MaxLength(2000) comentario?: string;
}

export class AtualizarDocumentoDto {
  @IsOptional() @IsString() @MaxLength(200) nome?: string;
  @IsOptional() @IsString() @MaxLength(2000) comentario?: string | null;
  @IsOptional() @IsIn(Object.values(StatusDocumento)) status?: StatusDocumento;
}
