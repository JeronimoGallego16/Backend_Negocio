import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bet } from '../bets/entities/bet.entity';
import { Fan } from '../fans/entities/fan.entity';
import { PaymentMethod } from '../payment-methods/entities/payment-method.entity';
import { FanPaymentMethod } from './entities/fan-payment-method.entity';
import { FanPaymentMethodMapper } from './mappers/fan-payment-method.mapper';
import { FanPaymentMethodsController } from './fan-payment-methods.controller';
import { FanPaymentMethodsService } from './fan-payment-methods.service';

/**
 * NestJS module for fan-owned payment methods.
 */
@Module({
  imports: [TypeOrmModule.forFeature([FanPaymentMethod, Fan, PaymentMethod, Bet])],
  controllers: [FanPaymentMethodsController],
  providers: [FanPaymentMethodsService, FanPaymentMethodMapper],
  exports: [FanPaymentMethodsService],
})
export class FanPaymentMethodsModule {}
