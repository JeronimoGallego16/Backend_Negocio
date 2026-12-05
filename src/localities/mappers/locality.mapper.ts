import { Injectable } from '@nestjs/common';
import { CreateLocalityDto } from '../dto/create-locality.dto';
import { LocalityResponseDto } from '../dto/locality-response.dto';
import { UpdateLocalityDto } from '../dto/update-locality.dto';
import { Locality, LocalityStatus } from '../entities/locality.entity';
import { Scenario } from '../../scenarios/entities/scenario.entity';

/**
 * Maps locality request data to entities and entities to responses.
 */
@Injectable()
export class LocalityMapper {
  /**
   * Creates a locality entity from request data and its owning scenario.
   *
   * @param dto - Locality data supplied by the caller.
   * @param scenario - Existing scenario that owns the locality.
   * @returns The populated locality entity.
   */
  toEntity(dto: CreateLocalityDto, scenario: Scenario): Locality {
    return Object.assign(new Locality(), {
      scenario,
      name: dto.name.trim(),
      type: dto.type,
      description: dto.description?.trim() || null,
      capacity: dto.capacity,
      ticketPrice: dto.ticketPrice ?? null,
      status: dto.status ?? LocalityStatus.ACTIVE,
    });
  }

  /**
   * Applies supplied request fields to an existing locality.
   *
   * @param entity - Existing locality to update.
   * @param dto - Fields to merge into the locality.
   * @returns The updated locality entity.
   */
  mergeEntity(entity: Locality, dto: UpdateLocalityDto): Locality {
    if (dto.name !== undefined) entity.name = dto.name.trim();
    if (dto.type !== undefined) entity.type = dto.type;
    if (dto.description !== undefined) {
      entity.description = dto.description?.trim() || null;
    }
    if (dto.capacity !== undefined) entity.capacity = dto.capacity;
    if (dto.ticketPrice !== undefined) entity.ticketPrice = dto.ticketPrice;
    if (dto.status !== undefined) entity.status = dto.status;
    return entity;
  }

  /**
   * Converts a locality entity to its response representation.
   *
   * @param entity - Locality to convert.
   * @returns The locality response DTO.
   */
  toResponseDto(entity: Locality): LocalityResponseDto {
    return {
      localityId: entity.localityId,
      scenarioId: entity.scenario.scenarioId,
      name: entity.name,
      type: entity.type,
      description: entity.description ?? null,
      capacity: entity.capacity,
      ticketPrice: entity.ticketPrice ?? null,
      status: entity.status,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }

  /**
   * Converts localities to response DTOs.
   *
   * @param entities - Localities to convert.
   * @returns The corresponding response DTOs.
   */
  toResponseDtoList(entities: Locality[]): LocalityResponseDto[] {
    return entities.map((entity) => this.toResponseDto(entity));
  }
}
