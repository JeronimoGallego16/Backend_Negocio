import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { CreateLocalityDto } from './dto/create-locality.dto';
import { LocalityResponseDto } from './dto/locality-response.dto';
import { UpdateLocalityDto } from './dto/update-locality.dto';
import { Locality, LocalityStatus } from './entities/locality.entity';
import { LocalityMapper } from './mappers/locality.mapper';

/**
 * Business logic for managing audience localities within sports scenarios.
 */
@Injectable()
export class LocalitiesService {
  /**
   * Creates the localities service.
   *
   * @param localityRepository - Repository used for locality persistence.
   * @param scenarioRepository - Repository used to validate scenario references.
   * @param localityMapper - Mapper for locality entities and response DTOs.
   */
  constructor(
    @InjectRepository(Locality)
    private readonly localityRepository: Repository<Locality>,
    @InjectRepository(Scenario)
    private readonly scenarioRepository: Repository<Scenario>,
    private readonly localityMapper: LocalityMapper,
  ) {}

  /**
   * Creates a locality under an existing scenario.
   *
   * @param dto - Data required to create the locality.
   * @returns The created locality.
   * @throws ApplicationError When the scenario does not exist or the name is duplicated.
   */
  async create(dto: CreateLocalityDto): Promise<LocalityResponseDto> {
    const scenario = await this.findScenario(dto.scenarioId);
    if (await this.existsByScenarioAndName(dto.scenarioId, dto.name.trim())) {
      throw ApplicationErrors.conflict(
        'A locality with this name already exists in this scenario',
      );
    }

    return this.localityMapper.toResponseDto(
      await this.saveLocality(this.localityMapper.toEntity(dto, scenario)),
    );
  }

  /**
   * Retrieves all localities with their owning scenario identifiers.
   *
   * @returns All registered localities.
   */
  async findAll(): Promise<LocalityResponseDto[]> {
    const localities = await this.localityRepository.find({
      relations: { scenario: true },
      order: { name: 'ASC', localityId: 'ASC' },
    });
    return this.localityMapper.toResponseDtoList(localities);
  }

  /**
   * Retrieves all localities belonging to a scenario.
   *
   * @param scenarioId - Owning scenario identifier.
   * @returns Localities registered under the scenario.
   * @throws ApplicationError When the scenario does not exist.
   */
  async findByScenario(scenarioId: number): Promise<LocalityResponseDto[]> {
    await this.findScenario(scenarioId);
    const localities = await this.localityRepository.find({
      where: { scenario: { scenarioId } },
      relations: { scenario: true },
      order: { name: 'ASC', localityId: 'ASC' },
    });
    return this.localityMapper.toResponseDtoList(localities);
  }

  /**
   * Retrieves a locality by its identifier.
   *
   * @param id - Locality identifier.
   * @returns The matching locality.
   * @throws ApplicationError When the locality does not exist.
   */
  async findOne(id: number): Promise<LocalityResponseDto> {
    return this.localityMapper.toResponseDto(await this.findLocality(id));
  }

  /**
   * Updates locality fields while preserving its owning scenario.
   *
   * @param id - Locality identifier.
   * @param dto - Fields to update.
   * @returns The updated locality.
   * @throws ApplicationError When the locality is missing or the new name is duplicated.
   */
  async update(
    id: number,
    dto: UpdateLocalityDto,
  ): Promise<LocalityResponseDto> {
    const locality = await this.findLocality(id);
    if (
      dto.name !== undefined &&
      dto.name.trim() !== locality.name &&
      (await this.existsByScenarioAndName(
        locality.scenario.scenarioId,
        dto.name.trim(),
      ))
    ) {
      throw ApplicationErrors.conflict(
        'A locality with this name already exists in this scenario',
      );
    }

    const merged = this.localityMapper.mergeEntity(locality, dto);
    if (
      !merged.name.trim() ||
      !Number.isInteger(merged.capacity) ||
      merged.capacity < 1 ||
      !Object.values(LocalityStatus).includes(merged.status)
    ) {
      throw ApplicationErrors.invalidInput(
        'name, a positive capacity and a valid status are required',
      );
    }

    return this.localityMapper.toResponseDto(await this.saveLocality(merged));
  }

  /**
   * Permanently deletes a locality without deleting its owning scenario.
   *
   * @param id - Locality identifier.
   * @returns A confirmation message.
   * @throws ApplicationError When the locality does not exist.
   */
  async remove(id: number): Promise<{ message: string }> {
    const locality = await this.findLocality(id);
    await this.localityRepository.remove(locality);
    return { message: `Locality #${id} deleted successfully` };
  }

  /**
   * Retrieves a locality and loads its owning scenario.
   *
   * @param id - Locality identifier.
   * @returns The matching locality.
   * @throws ApplicationError When the locality does not exist.
   */
  private async findLocality(id: number): Promise<Locality> {
    const locality = await this.localityRepository.findOne({
      where: { localityId: id },
      relations: { scenario: true },
    });
    if (!locality) {
      throw ApplicationErrors.notFound(`Locality with id ${id} not found`);
    }
    return locality;
  }

  /**
   * Retrieves the scenario referenced by a locality.
   *
   * @param id - Scenario identifier.
   * @returns The matching scenario.
   * @throws ApplicationError When the scenario does not exist.
   */
  private async findScenario(id: number): Promise<Scenario> {
    const scenario = await this.scenarioRepository.findOne({
      where: { scenarioId: id },
    });
    if (!scenario) {
      throw ApplicationErrors.notFound(`Scenario with id ${id} not found`);
    }
    return scenario;
  }

  /**
   * Checks whether a name is already used by a locality in a scenario.
   *
   * @param scenarioId - Owning scenario identifier.
   * @param name - Locality name to check.
   * @returns Whether the name is already present in the scenario.
   */
  private async existsByScenarioAndName(
    scenarioId: number,
    name: string,
  ): Promise<boolean> {
    const locality = await this.localityRepository.findOne({
      where: { scenario: { scenarioId }, name },
    });
    return locality !== null;
  }

  /**
   * Saves a locality and translates unique-key races to a conflict.
   *
   * @param locality - Locality to persist.
   * @returns The saved locality with its scenario loaded.
   * @throws ApplicationError When a concurrent request creates a duplicate name.
   */
  private async saveLocality(locality: Locality): Promise<Locality> {
    try {
      const saved = await this.localityRepository.save(locality);
      return this.findLocality(saved.localityId);
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict(
          'A locality with this name already exists in this scenario',
        );
      }
      throw error;
    }
  }
}
