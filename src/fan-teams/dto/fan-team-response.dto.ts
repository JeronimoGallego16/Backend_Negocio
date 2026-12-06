/**
 * Response data representing a team associated with a fan.
 */
export class FanTeamTeamResponseDto {
  teamId!: number;
  name!: string;
  category!: string;
  sportId?: number | null;
}

/**
 * Response data representing an association between a fan and a team.
 */
export class FanTeamResponseDto {
  fanTeamId!: number;
  fanUserId!: string;
  teamId!: number;
  team?: FanTeamTeamResponseDto;
}
