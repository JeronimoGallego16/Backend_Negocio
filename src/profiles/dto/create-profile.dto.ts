import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  ValidateNested,
} from 'class-validator';
import { PlayerDto } from '../../players/dto/player.dto';

export enum ProfileType {
  FAN = 'FAN',
  PLAYER = 'PLAYER',
}

export class CreateProfileDto {
  @IsInt()
  @IsPositive()
  userId!: number;

  @IsEnum(ProfileType)
  profileType!: ProfileType;

  @IsOptional()
  @ValidateNested()
  @Type(() => PlayerDto)
  player?: PlayerDto;
}
