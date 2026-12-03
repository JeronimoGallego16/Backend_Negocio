import { IsDateString, IsIn, IsOptional } from 'class-validator';
import { BetStatus } from '../entities/bet.entity';

/**
 * Request data for settling an existing bet.
 */
export class SettleBetDto {
  @IsIn([BetStatus.WON, BetStatus.LOST, BetStatus.VOIDED])
  status!: BetStatus.WON | BetStatus.LOST | BetStatus.VOIDED;

  @IsOptional()
  @IsDateString()
  settledAt?: string;
}
