import { IsInt, Min } from 'class-validator';

/**
 * Request data for assigning a scenario to a tournament.
 */
export class CreateTournamentScenarioDto {
  @IsInt()
  @Min(1)
  tournamentId!: number;

  @IsInt()
  @Min(1)
  scenarioId!: number;
}
