import { IsIn, IsString, MinLength } from 'class-validator';
import { TemaUsuario } from '@disk/shared';

export class LoginDto {
  @IsString() login: string;
  @IsString() senha: string;
}

export class RefreshDto {
  @IsString() refreshToken: string;
}

export class PreferenciasDto {
  @IsIn(Object.values(TemaUsuario), { message: 'Tema inválido' }) tema: TemaUsuario;
}

export class TrocarSenhaDto {
  @IsString() senhaAtual: string;
  @IsString() @MinLength(8, { message: 'A nova senha precisa ter pelo menos 8 caracteres' })
  novaSenha: string;
}
