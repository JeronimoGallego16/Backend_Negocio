import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { TournamentScenario } from '../tournament-scenarios/entities/tournament-scenario.entity';
import { Locality } from '../localities/entities/locality.entity';
import { ScenarioDto } from './dto/scenario.dto';
import { ScenarioResponseDto } from './dto/scenario-response.dto';
import { Scenario, ScenarioStatus } from './entities/scenario.entity';
import { ScenarioMapper } from './mappers/scenario.mapper';

/**
 * Business logic for managing sports venues and their hierarchy.
 */
@Injectable()
export class ScenariosService {
  /**
   * Creates the scenarios service.
   *
   * @param scenarioRepository - Repository used for scenario persistence.
   * @param tournamentScenarioRepository - Repository used to check assignments.
   * @param localityRepository - Repository used to check scenario localities.
   * @param scenarioMapper - Mapper for scenario entities and response DTOs.
   */
  constructor(
    @InjectRepository(Scenario)
    private readonly scenarioRepository: Repository<Scenario>,
    @InjectRepository(TournamentScenario)
    private readonly tournamentScenarioRepository: Repository<TournamentScenario>,
    @InjectRepository(Locality)
    private readonly localityRepository: Repository<Locality>,
    private readonly scenarioMapper: ScenarioMapper,
  ) {}

  /**
   * Creates a scenario after validating its required fields and parent.
   *
   * @param dto - Scenario data to create.
   * @returns The created scenario.
   * @throws ApplicationError When data is invalid or the parent is missing.
   */
  async create(dto: ScenarioDto): Promise<ScenarioResponseDto> {
    this.validateRequiredFields(dto);
    const scenario = this.scenarioMapper.toEntity(dto);
    if (dto.parentScenarioId !== undefined && dto.parentScenarioId !== null) {
      scenario.parentScenario = await this.findScenario(dto.parentScenarioId);
    }
    return this.scenarioMapper.toResponseDto(
      await this.scenarioRepository.save(scenario),
    );
  }

  /**
   * Retrieves all scenarios with their parent identifiers.
   *
   * @returns All registered scenarios.
   */
  async findAll(): Promise<ScenarioResponseDto[]> {
    const scenarios = await this.scenarioRepository.find({
      relations: { parentScenario: true, localities: true },
      order: { name: 'ASC', scenarioId: 'ASC' },
    });
    return this.scenarioMapper.toResponseDtoList(scenarios);
  }

  /**
   * Retrieves a scenario by its identifier.
   *
   * @param id - Scenario identifier.
   * @returns The matching scenario.
   * @throws ApplicationError When the scenario does not exist.
   */
  async findOne(id: number): Promise<ScenarioResponseDto> {
    return this.scenarioMapper.toResponseDto(await this.findScenario(id));
  }

  /**
   * Updates scenario fields and validates any changed parent relationship.
   *
   * @param id - Scenario identifier.
   * @param dto - Fields to update.
   * @returns The updated scenario.
   * @throws ApplicationError When the scenario, parent, or update is invalid.
   */
  async update(id: number, dto: ScenarioDto): Promise<ScenarioResponseDto> {
    const scenario = await this.findScenario(id);
    const merged = this.scenarioMapper.mergeEntity(scenario, dto);
    this.validateCompleteScenario(merged);

    if (dto.parentScenarioId !== undefined) {
      merged.parentScenario =
        dto.parentScenarioId === null
          ? null
          : await this.findValidParent(dto.parentScenarioId, id);
    }

    return this.scenarioMapper.toResponseDto(
      await this.scenarioRepository.save(merged),
    );
  }

  /**
   * Permanently deletes a scenario only when it has no dependent records.
   *
   * @param id - Scenario identifier.
   * @returns A confirmation message.
   * @throws ApplicationError When the scenario has children or assignments.
   */
  async remove(id: number): Promise<{ message: string }> {
    const scenario = await this.findScenario(id);
    const [childCount, assignmentCount, localityCount] = await Promise.all([
      this.scenarioRepository.count({
        where: { parentScenario: { scenarioId: id } },
      }),
      this.tournamentScenarioRepository.count({
        where: { scenario: { scenarioId: id } },
      }),
      this.localityRepository.count({
        where: { scenario: { scenarioId: id } },
      }),
    ]);

    if (childCount > 0) {
      throw ApplicationErrors.conflict(
        'A scenario with child scenarios cannot be deleted',
      );
    }
    if (assignmentCount > 0) {
      throw ApplicationErrors.conflict(
        'A scenario with tournament assignments cannot be deleted',
      );
    }
    if (localityCount > 0) {
      throw ApplicationErrors.conflict(
        'A scenario with localities cannot be deleted',
      );
    }

    await this.scenarioRepository.remove(scenario);
    return { message: `Scenario #${id} deleted successfully` };
  }

  /**
   * Retrieves a scenario and loads its parent relationship.
   *
   * @param id - Scenario identifier.
   * @returns The matching scenario.
   * @throws ApplicationError When the scenario does not exist.
   */
  private async findScenario(id: number): Promise<Scenario> {
    const scenario = await this.scenarioRepository.findOne({
      where: { scenarioId: id },
      relations: { parentScenario: true, localities: true },
    });
    if (!scenario) {
      throw ApplicationErrors.notFound(`Scenario with id ${id} not found`);
    }
    return scenario;
  }

  /**
   * Retrieves a prospective parent and ensures it does not create a cycle.
   *
   * @param parentId - Prospective parent identifier.
   * @param scenarioId - Scenario being updated.
   * @returns The valid parent scenario.
   * @throws ApplicationError When the parent is missing or creates a cycle.
   */
  private async findValidParent(
    parentId: number,
    scenarioId: number,
  ): Promise<Scenario> {
    let currentId: number | null = parentId;
    const visited = new Set<number>();

    while (currentId !== null) {
      if (currentId === scenarioId) {
        throw ApplicationErrors.conflict(
          'A scenario cannot be its own ancestor',
        );
      }
      if (visited.has(currentId)) {
        throw ApplicationErrors.conflict(
          'The existing scenario hierarchy contains a cycle',
        );
      }
      visited.add(currentId);
      const current = await this.findScenario(currentId);
      currentId = current.parentScenario?.scenarioId ?? null;
    }

    return this.findScenario(parentId);
  }

  /**
   * Validates required fields on scenario creation.
   *
   * @param dto - Scenario data supplied by the caller.
   * @returns Nothing when all required fields are present.
   */
  private validateRequiredFields(dto: ScenarioDto): void {
    if (!dto.name?.trim() || !dto.address?.trim() || !dto.city?.trim()) {
      throw ApplicationErrors.invalidInput(
        'name, address and city are required',
      );
    }
  }

  /**
   * Ensures a merged scenario still contains valid required data.
   *
   * @param scenario - Scenario being updated.
   * @returns Nothing when all required fields are present.
   */
  private validateCompleteScenario(scenario: Scenario): void {
    if (
      !scenario.name?.trim() ||
      !scenario.address?.trim() ||
      !scenario.city?.trim() ||
      !Object.values(ScenarioStatus).includes(scenario.status)
    ) {
      throw ApplicationErrors.invalidInput(
        'name, address, city and a valid status are required',
      );
    }
  }
}
