import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateSpatialPositionDto } from './create-spatial-position.dto';

export class CreatePositionBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CreateSpatialPositionDto)
  positions!: CreateSpatialPositionDto[];
}
