import { Body, Controller, Get, HttpCode, Ip, Patch, Post } from '@nestjs/common';
import type { UsuarioReq } from '../common/contexto';
import { PermiteTrocarSenha, Publico, UsuarioAtual } from '../common/decorators';
import { LoginDto, PreferenciasDto, RefreshDto, TrocarSenhaDto } from './auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto.login, dto.senha, ip);
  }

  @Publico()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @PermiteTrocarSenha()
  @Get('me')
  me(@UsuarioAtual() usuario: UsuarioReq) {
    return this.auth.sessao(usuario.id);
  }

  /** Preferências pessoais do usuário logado (tema claro/escuro/sistema). */
  @PermiteTrocarSenha()
  @Patch('preferencias')
  preferencias(@UsuarioAtual() usuario: UsuarioReq, @Body() dto: PreferenciasDto) {
    return this.auth.salvarPreferencias(usuario.id, dto.tema);
  }

  @PermiteTrocarSenha()
  @Post('trocar-senha')
  @HttpCode(200)
  trocarSenha(@UsuarioAtual() usuario: UsuarioReq, @Body() dto: TrocarSenhaDto) {
    return this.auth.trocarSenha(usuario.id, dto.senhaAtual, dto.novaSenha);
  }
}
