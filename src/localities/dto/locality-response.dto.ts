import { LocalityStatus, LocalityType } from '../entities/locality.entity';

/**
 * Response data representing a locality.
 */
export class LocalityResponseDto {
  localityId!: number;
  scenarioId!: number;
  name!: string;
  type!: LocalityType;
  description!: string | null;
  capacity!: number;
  status!: LocalityStatus;
  createdAt!: Date;
  updatedAt!: Date;
}
