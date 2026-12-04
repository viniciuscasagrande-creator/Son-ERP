import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { PaginacaoDto } from '../common/paginacao';

export class PesquisarUsuariosDto extends PaginacaoDto {
  @IsOptional() @IsString() busca?: string;

  @IsOptional()
  @Transform(({ value }) => (value === undefined || value === '' ? undefined : value === 'true'))
  @IsBoolean()
  ativo?: boolean;
}

export class CriarUsuarioDto {
  @IsString() @MinLength(3) nome: string;

  @IsString()
  @Matches(/^[a-z0-9._-]{3,30}$/, {
    message: 'Login: 3 a 30 caracteres, só letras minúsculas, números, ponto, hífen e _',
  })
  login: string;

  @IsOptional() @IsEmail() email?: string;
  @Type(() => Number) @IsInt() perfilId: number;

  @IsString() @MinLength(8, { message: 'A senha inicial precisa ter pelo menos 8 caracteres' })
  senha: string;
}

export class AtualizarUsuarioDto {
  @IsOptional() @IsString() @MinLength(3) nome?: string;
  @IsOptional() @IsEmail() email?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() perfilId?: number;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

export class RedefinirSenhaDto {
  @IsString() @MinLength(8, { message: 'A senha precisa ter pelo menos 8 caracteres' })
  senha: string;
}
