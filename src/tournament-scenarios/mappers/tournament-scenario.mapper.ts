import { Injectable } from '@nestjs/common';
import { Scenario } from '../../scenarios/entities/scenario.entity';
import { Tournament } from '../../tournaments/entities/tournament.entity';
import { TournamentScenarioResponseDto } from '../dto/tournament-scenario-response.dto';
import {
  TournamentScenario,
  TournamentScenarioStatus,
} from '../entities/tournament-scenario.entity';

/**
 * Maps tournament-scenario assignments between entities and DTOs.
 */
@Injectable()
export class TournamentScenarioMapper {
  /**
   * Creates an assignment entity from validated related entities.
   *
   * @param dto - Tournament and scenario identifiers.
   * @param tournament - Existing tournament to associate.
   * @param scenario - Existing scenario to associate.
   * @returns The populated assignment entity.
   */
  toEntity(
    tournament: Tournament,
    scenario: Scenario,
  ): TournamentScenario {
    return Object.assign(new TournamentScenario(), {
      tournament,
      scenario,
      status: TournamentScenarioStatus.ASSIGNED,
      assignedAt: new Date(),
    });
  }

  /**
   * Converts an assignment entity to its response representation.
   *
   * @param entity - Assignment to convert.
   * @returns The assignment response DTO.
   */
  toResponseDto(entity: TournamentScenario): TournamentScenarioResponseDto {
    return {
      tournamentScenarioId: entity.tournamentScenarioId,
      tournamentId: entity.tournament.tournamentId,
      scenarioId: entity.scenario.scenarioId,
      status: entity.status,
      assignedAt: entity.assignedAt,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  /**
   * Converts assignments to response DTOs.
   *
   * @param entities - Assignments to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(
    entities: TournamentScenario[],
  ): TournamentScenarioResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
