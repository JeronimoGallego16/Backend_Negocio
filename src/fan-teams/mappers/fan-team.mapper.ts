import { Injectable } from '@nestjs/common';
import { Fan } from '../../fans/entities/fan.entity';
import { Team } from '../../teams/entities/team.entity';
import { FanTeamResponseDto } from '../dto/fan-team-response.dto';
import { FanTeam } from '../entities/fan-team.entity';

/**
 * Maps fan-team association data between entities and response DTOs.
 */
@Injectable()
export class FanTeamMapper {
  /**
   * Creates a fan-team association entity from validated related entities.
   *
   * @param fan - Existing fan to associate.
   * @param team - Existing team to associate.
   * @returns The populated fan-team association entity.
   */
  toEntity(fan: Fan, team: Team): FanTeam {
    return Object.assign(new FanTeam(), {
      fan,
      team,
    });
  }

  /**
   * Converts a fan-team association entity to its response representation.
   *
   * @param entity - Fan-team association to convert.
   * @returns The fan-team response DTO.
   */
  toResponseDto(entity: FanTeam): FanTeamResponseDto {
    return {
      fanTeamId: entity.fanTeamId,
      fanUserId: entity.fan.userId,
      teamId: entity.team.teamId,
      team: {
        teamId: entity.team.teamId,
        name: entity.team.name,
        category: entity.team.category,
        sportId: entity.team.sportId ?? null,
      },
    };
  }

  /**
   * Converts fan-team association entities to response DTOs.
   *
   * @param entities - Fan-team associations to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: FanTeam[]): FanTeamResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
