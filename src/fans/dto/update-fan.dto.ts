import { IsBoolean } from 'class-validator';

export class UpdateFanDto {
  @IsBoolean()
  isActive!: boolean;
}
