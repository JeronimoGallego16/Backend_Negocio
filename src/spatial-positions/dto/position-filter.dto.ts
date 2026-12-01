import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class PositionFilterDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  playerId?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ballId?: number;
}
