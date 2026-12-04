import { Controller, Get, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString } from 'class-validator';
import { Permissao } from '../common/decorators';
import { PaginacaoDto } from '../common/paginacao';
import { AuditoriaService } from './auditoria.service';

class PesquisarAuditoriaDto extends PaginacaoDto {
  @IsOptional() @IsString() entidade?: string;
  @IsOptional() @IsString() entidadeId?: string;
  @IsOptional() @Type(() => Number) @IsInt() usuarioId?: number;
}

@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly service: AuditoriaService) {}

  @Get()
  @Permissao('auditoria.ver')
  pesquisar(@Query() f: PesquisarAuditoriaDto) {
    return this.service.pesquisar(f);
  }
}
