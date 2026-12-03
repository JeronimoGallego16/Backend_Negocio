import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Bet } from './entities/bet.entity';
import { BetMapper } from './mappers/bet.mapper';
import { BetsController } from './bets.controller';
import { BetsService } from './bets.service';

/**
 * NestJS module for the bets domain.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Bet])],
  controllers: [BetsController],
  providers: [BetsService, BetMapper],
  exports: [BetsService],
})
export class BetsModule {}
