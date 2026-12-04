import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import type { UsuarioReq } from '../common/contexto';
import { PermiteTrocarSenha, Publico, UsuarioAtual } from '../common/decorators';
import { LoginDto, RefreshDto, TrocarSenhaDto } from './auth.dto';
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

  @PermiteTrocarSenha()
  @Post('trocar-senha')
  @HttpCode(200)
  trocarSenha(@UsuarioAtual() usuario: UsuarioReq, @Body() dto: TrocarSenhaDto) {
    return this.auth.trocarSenha(usuario.id, dto.senhaAtual, dto.novaSenha);
  }
}
