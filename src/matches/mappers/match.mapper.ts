import { Injectable } from '@nestjs/common';
import { MatchDto } from '../dto/match.dto';
import { MatchResponseDto } from '../dto/match-response.dto';
import { Match } from '../entities/match.entity';
import { Phase } from '../../phases/entities/phase.entity';

/**
 * Maps match request data to entities and entities to responses.
 */
@Injectable()
export class MatchMapper {
  /**
   * Creates a match entity from request data.
   *
   * @param dto - Match data supplied by the caller.
   * @returns The populated match entity.
   */
  toEntity(dto: MatchDto): Match {
    const entity = Object.assign(new Match(), {
      duration: dto.duration,
      state: dto.state,
      scenarioId: dto.scenarioId ?? null,
      homeScore: dto.homeScore,
      awayScore: dto.awayScore,
      roundName: dto.roundName,
      bracketPosition: dto.bracketPosition,
      nextMatchId: dto.nextMatchId,
      isThirdPlace: dto.isThirdPlace ?? false,
      resultRegistered:
        dto.homeScore != null &&
        dto.awayScore != null &&
        dto.homeTeamId != null &&
        dto.awayTeamId != null,
    });
    if (dto.homeTeamId === null) entity.homeTeam = null;
    if (dto.awayTeamId === null) entity.awayTeam = null;
    if (dto.phaseId !== undefined) {
      entity.phase = { phaseId: dto.phaseId } as Phase;
    }
    return entity;
  }

  /**
   * Applies supplied request fields to an existing match.
   *
   * @param entity - Existing match to update.
   * @param dto - Fields to merge into the match.
   * @returns The updated match entity.
   */
  mergeEntity(entity: Match, dto: MatchDto): Match {
    if (dto.duration !== undefined) entity.duration = dto.duration;
    if (dto.state !== undefined) entity.state = dto.state;
    if (dto.scenarioId !== undefined) entity.scenarioId = dto.scenarioId;
    if (dto.homeScore !== undefined) entity.homeScore = dto.homeScore;
    if (dto.awayScore !== undefined) entity.awayScore = dto.awayScore;
    if (dto.roundName !== undefined) entity.roundName = dto.roundName;
    if (dto.bracketPosition !== undefined) {
      entity.bracketPosition = dto.bracketPosition;
    }
    if (dto.nextMatchId !== undefined) entity.nextMatchId = dto.nextMatchId;
    if (dto.isThirdPlace !== undefined) {
      entity.isThirdPlace = dto.isThirdPlace;
    }
    entity.resultRegistered = Boolean(
      entity.homeScore != null &&
        entity.awayScore != null &&
        entity.homeTeam &&
        entity.awayTeam,
    );
    if (dto.phaseId !== undefined) {
      entity.phase = { phaseId: dto.phaseId } as Phase;
    }
    return entity;
  }

  /**
   * Converts a match entity to its response representation.
   *
   * @param entity - Match to convert.
   * @returns The match response DTO.
   */
  toResponseDto(entity: Match): MatchResponseDto {
    return {
      matchId: entity.matchId,
      duration: entity.duration,
      state: entity.state,
      phaseId: entity.phase?.phaseId,
      scenarioId: entity.scenarioId ?? null,
      homeTeamId: entity.homeTeam?.teamId ?? null,
      awayTeamId: entity.awayTeam?.teamId ?? null,
      homeScore: entity.homeScore,
      awayScore: entity.awayScore,
      roundName: entity.roundName,
      bracketPosition: entity.bracketPosition,
      nextMatchId: entity.nextMatchId,
      isThirdPlace: entity.isThirdPlace ?? false,
      resultRegistered: Boolean(
        entity.resultRegistered &&
          entity.homeTeam &&
          entity.awayTeam &&
          entity.homeScore != null &&
          entity.awayScore != null,
      ),
    };
  }

  /**
   * Converts a list of match entities to response DTOs.
   *
   * @param entities - Matches to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: Match[]): MatchResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
