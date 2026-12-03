import { IsDateString, ValidateIf } from 'class-validator';

/**
 * Request data for cancelling a pending bet.
 */
export class CancelBetDto {
  @IsDateString()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  cancelledAt?: string;
}
