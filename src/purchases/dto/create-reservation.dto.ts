import { IsInt, Max, Min } from 'class-validator';

export class CreateReservationDto {
  @IsInt()
  @Min(1)
  matchId!: number;

  @IsInt()
  @Min(1)
  localityId!: number;

  @IsInt()
  @Min(1)
  @Max(3)
  quantity!: number;
}
