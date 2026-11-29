import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateLocalityDto } from './create-locality.dto';

/**
 * Request data for updating a locality without changing its owning scenario.
 */
export class UpdateLocalityDto extends PartialType(
  OmitType(CreateLocalityDto, ['scenarioId'] as const),
) {}
