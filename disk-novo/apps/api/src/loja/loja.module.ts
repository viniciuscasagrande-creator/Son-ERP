import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { EstruturaModule } from '../estrutura/estrutura.module';
import { VendasModule } from '../vendas/vendas.module';
import { CheckoutService } from './checkout.service';
import { ClienteAuthService } from './cliente-auth.service';
import { ClienteGuard } from './cliente.guard';
import { LojaController } from './loja.controller';
import { VitrineService } from './vitrine.service';

@Module({
  imports: [JwtModule.register({}), EstruturaModule, VendasModule],
  controllers: [LojaController],
  providers: [VitrineService, CheckoutService, ClienteAuthService, ClienteGuard],
})
export class LojaModule {}
