import { ScenarioStatus } from '../entities/scenario.entity';

/**
 * Response data representing a sports venue.
 */
export class ScenarioResponseDto {
  scenarioId!: number;
  name!: string;
  description!: string | null;
  address!: string;
  city!: string;
  status!: ScenarioStatus;
  parentScenarioId!: number | null;
  capacity!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
