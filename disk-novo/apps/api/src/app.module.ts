import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ContextoMiddleware } from './common/contexto';
import { PrismaModule } from './prisma/prisma.module';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { AuthModule } from './auth/auth.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { PerfisModule } from './perfis/perfis.module';
import { HealthModule } from './health/health.module';
import { ClientesModule } from './clientes/clientes.module';
import { CadastrosModule } from './cadastros/cadastros.module';
import { ArmazenamentoModule } from './armazenamento/armazenamento.module';
import { EventosModule } from './eventos/eventos.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditoriaModule,
    AuthModule,
    UsuariosModule,
    PerfisModule,
    HealthModule,
    ClientesModule,
    CadastrosModule,
    ArmazenamentoModule,
    EventosModule,
    // Próximos módulos (um por menu do Sige): estrutura,
    // vendas, pagamentos, ingressos, caixa, financeiro, relatorios...
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ContextoMiddleware).forRoutes('*');
  }
}
