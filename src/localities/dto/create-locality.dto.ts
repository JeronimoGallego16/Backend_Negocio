import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { LocalityStatus, LocalityType } from '../entities/locality.entity';

/**
 * Request data for creating a locality within a scenario.
 */
export class CreateLocalityDto {
  @IsInt()
  @Min(1)
  scenarioId!: number;

  @IsString()
  @Matches(/\S/)
  @MaxLength(100)
  name!: string;

  @IsIn(Object.values(LocalityType))
  type!: LocalityType;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsInt()
  @Min(1)
  capacity!: number;

  @IsOptional()
  @IsString()
  @Matches(/^(?=.*[1-9])(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/)
  ticketPrice?: string | null;

  @IsOptional()
  @IsIn(Object.values(LocalityStatus))
  status?: LocalityStatus;
}
