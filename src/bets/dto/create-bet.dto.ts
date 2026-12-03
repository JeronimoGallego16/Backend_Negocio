import {
  IsDateString,
  IsNumber,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Request data for creating a bet.
 */
export class CreateBetDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  stake!: number;

  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(1.001)
  odds!: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  selection!: string;

  @IsDateString()
  @ValidateIf((_object, value: unknown) => value !== undefined)
  placedAt?: string;
}
