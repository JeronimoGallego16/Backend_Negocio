import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class CreateSpatialPositionDto {
  @IsInt()
  @Min(1)
  matchId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  playerId?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  ballId?: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  x!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  y!: number;
}
