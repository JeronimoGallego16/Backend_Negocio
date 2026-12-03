import { IsInt, IsNumber, IsString, Matches, MaxLength, Min } from 'class-validator';

/**
 * Request data for creating a bet.
 */
export class CreateBetDto {
  @IsInt()
  @Min(1)
  matchId!: number;

  @IsInt()
  @Min(1)
  fanPaymentMethodId!: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  selection!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  stake!: number;
}
