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
import { EstruturaModule } from './estrutura/estrutura.module';
import { CaixaModule } from './caixa/caixa.module';
import { VendasModule } from './vendas/vendas.module';
import { PagamentosModule } from './pagamentos/pagamentos.module';
import { EmailModule } from './email/email.module';
import { LojaModule } from './loja/loja.module';
import { IngressosModule } from './ingressos/ingressos.module';
import { FinanceiroModule } from './financeiro/financeiro.module';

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
    EstruturaModule,
    CaixaModule,
    VendasModule,
    PagamentosModule,
    EmailModule,
    LojaModule,
    IngressosModule,
    FinanceiroModule,
    // Próximos módulos (um por menu do Sige): ingressos, financeiro, relatorios...
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ContextoMiddleware).forRoutes('*');
  }
}
