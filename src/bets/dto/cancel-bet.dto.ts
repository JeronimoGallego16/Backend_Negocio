import { IsDateString, IsOptional } from 'class-validator';

/**
 * Request data for cancelling a pending bet.
 */
export class CancelBetDto {
  @IsOptional()
  @IsDateString()
  cancelledAt?: string;
}
