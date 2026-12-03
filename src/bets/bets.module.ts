import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fan } from '../fans/entities/fan.entity';
import { FanPaymentMethod } from '../fan-payment-methods/entities/fan-payment-method.entity';
import { Match } from '../matches/entities/match.entity';
import { Bet } from './entities/bet.entity';
import { BetMapper } from './mappers/bet.mapper';
import { BetsController } from './bets.controller';
import { BetsService } from './bets.service';

/**
 * NestJS module for the bets domain.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Bet, Fan, Match, FanPaymentMethod])],
  controllers: [BetsController],
  providers: [BetsService, BetMapper],
  exports: [BetsService],
})
export class BetsModule {}
