import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FanPaymentMethod } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { PaymentMethodMapper } from './mappers/payment-method.mapper';
import { PaymentMethodsController } from './payment-methods.controller';
import { PaymentMethodsService } from './payment-methods.service';

/**
 * NestJS module for the payment methods catalog domain.
 */
@Module({
  imports: [TypeOrmModule.forFeature([PaymentMethod, FanPaymentMethod])],
  controllers: [PaymentMethodsController],
  providers: [PaymentMethodsService, PaymentMethodMapper],
  exports: [PaymentMethodsService],
})
export class PaymentMethodsModule {}
