import { Injectable } from '@nestjs/common';
import { ScenarioDto } from '../dto/scenario.dto';
import { ScenarioResponseDto } from '../dto/scenario-response.dto';
import { LocalityStatus } from '../../localities/entities/locality.entity';
import { Scenario, ScenarioStatus } from '../entities/scenario.entity';

/**
 * Maps scenario request data to entities and entities to responses.
 */
@Injectable()
export class ScenarioMapper {
  /**
   * Creates a scenario entity from request data.
   *
   * @param dto - Scenario data supplied by the caller.
   * @returns The populated scenario entity.
   */
  toEntity(dto: ScenarioDto): Scenario {
    const scenario = new Scenario();
    this.mergeEntity(scenario, dto);
    scenario.status = dto.status ?? ScenarioStatus.ACTIVE;
    return scenario;
  }

  /**
   * Applies supplied request fields to an existing scenario.
   *
   * @param entity - Existing scenario to update.
   * @param dto - Fields to merge into the scenario.
   * @returns The updated scenario entity.
   */
  mergeEntity(entity: Scenario, dto: ScenarioDto): Scenario {
    if (dto.name !== undefined) entity.name = dto.name.trim();
    if (dto.description !== undefined) {
      entity.description = dto.description?.trim() || null;
    }
    if (dto.address !== undefined) entity.address = dto.address.trim();
    if (dto.city !== undefined) entity.city = dto.city.trim();
    if (dto.status !== undefined) entity.status = dto.status;
    return entity;
  }

  /**
   * Converts a scenario entity to its response representation.
   *
   * @param entity - Scenario to convert.
   * @returns The scenario response DTO.
   */
  toResponseDto(entity: Scenario): ScenarioResponseDto {
    return {
      scenarioId: entity.scenarioId,
      name: entity.name,
      description: entity.description ?? null,
      address: entity.address,
      city: entity.city,
      status: entity.status,
      parentScenarioId: entity.parentScenario?.scenarioId ?? null,
      capacity:
        entity.localities
          ?.filter((locality) => locality.status === LocalityStatus.ACTIVE)
          .reduce((total, locality) => total + locality.capacity, 0) ?? 0,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  /**
   * Converts scenarios to response DTOs.
   *
   * @param entities - Scenarios to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: Scenario[]): ScenarioResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
