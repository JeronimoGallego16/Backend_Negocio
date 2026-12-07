import { IsInt, Min } from 'class-validator';

/**
 * Request data for associating an authenticated fan with a team.
 */
export class CreateFanTeamDto {
  /**
   * Identifier of the team to associate.
   */
  @IsInt()
  @Min(1)
  teamId!: number;
}
