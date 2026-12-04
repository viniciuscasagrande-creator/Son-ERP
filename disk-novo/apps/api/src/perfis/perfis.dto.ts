import { ArrayUnique, IsArray, IsString, MinLength } from 'class-validator';

export class SalvarPerfilDto {
  @IsString() @MinLength(2) nome: string;
  @IsArray() @ArrayUnique() @IsString({ each: true }) permissoes: string[];
}
