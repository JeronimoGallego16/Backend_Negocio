import { TournamentScenarioStatus } from '../entities/tournament-scenario.entity';

/**
 * Response data representing a tournament-scenario assignment.
 */
export class TournamentScenarioResponseDto {
  tournamentScenarioId!: number;
  tournamentId!: number;
  scenarioId!: number;
  status!: TournamentScenarioStatus;
  assignedAt!: Date;
  createdAt!: Date;
  updatedAt!: Date;
}
