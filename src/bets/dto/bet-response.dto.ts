import { BetStatus } from '../entities/bet.entity';

/**
 * Response data representing a bet.
 */
export class BetResponseDto {
  betId!: number;
  fanId!: string;
  matchId!: number;
  fanPaymentMethodId!: number;
  stake!: string;
  placedAt!: Date;
  odds!: string;
  selection!: string;
  status!: BetStatus;
  payoutAmount!: string;
  settledAt!: Date | null;
}
