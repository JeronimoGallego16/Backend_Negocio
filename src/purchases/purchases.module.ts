import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Purchase } from './entities/purchase.entity';
import { EpaycoConfirmationService } from './epayco-confirmation.service';
import { PaymentSettlementService } from './payment-settlement.service';
import { PurchasesController } from './purchases.controller';
import { PurchasesService } from './purchases.service';
import { EpaycoCheckoutService } from './epayco-checkout.service';
import { EpaycoWebhookController } from './epayco-webhook.controller';
import { PurchasesRepository } from './repositories/purchases.repository';

@Module({
  imports: [TypeOrmModule.forFeature([Purchase])],
  controllers: [PurchasesController, EpaycoWebhookController],
  providers: [
    PurchasesService,
    PurchasesRepository,
    EpaycoCheckoutService,
    EpaycoConfirmationService,
    PaymentSettlementService,
  ],
  exports: [PurchasesService],
})
export class PurchasesModule {}
