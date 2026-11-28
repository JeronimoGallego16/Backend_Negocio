import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Scenario, ScenarioStatus } from '../scenarios/entities/scenario.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { CreateTournamentScenarioDto } from './dto/create-tournament-scenario.dto';
import { TournamentScenarioResponseDto } from './dto/tournament-scenario-response.dto';
import {
  TournamentScenario,
  TournamentScenarioStatus,
} from './entities/tournament-scenario.entity';
import { TournamentScenarioMapper } from './mappers/tournament-scenario.mapper';

/**
 * Business logic for assigning scenarios to tournaments.
 */
@Injectable()
export class TournamentScenariosService {
  /**
   * Creates the tournament-scenarios service.
   *
   * @param assignmentRepository - Repository for tournament-scenario assignments.
   * @param tournamentRepository - Repository used to validate tournaments.
   * @param scenarioRepository - Repository used to validate scenarios.
   * @param assignmentMapper - Mapper for assignment entities and DTOs.
   */
  constructor(
    @InjectRepository(TournamentScenario)
    private readonly assignmentRepository: Repository<TournamentScenario>,
    @InjectRepository(Tournament)
    private readonly tournamentRepository: Repository<Tournament>,
    @InjectRepository(Scenario)
    private readonly scenarioRepository: Repository<Scenario>,
    private readonly assignmentMapper: TournamentScenarioMapper,
  ) {}

  /**
   * Assigns an active scenario to an existing tournament.
   *
   * @param dto - Tournament and scenario identifiers.
   * @returns The created or reactivated assignment.
   * @throws ApplicationError When either resource is missing or already assigned.
   */
  async assign(
    dto: CreateTournamentScenarioDto,
  ): Promise<TournamentScenarioResponseDto> {
    const [tournament, scenario] = await Promise.all([
      this.findTournament(dto.tournamentId),
      this.findScenario(dto.scenarioId),
    ]);

    if (scenario.status !== ScenarioStatus.ACTIVE) {
      throw ApplicationErrors.conflict(
        'An inactive scenario cannot be assigned to a tournament',
      );
    }

    const existing = await this.findByPair(dto.tournamentId, dto.scenarioId);
    if (existing?.status === TournamentScenarioStatus.ASSIGNED) {
      throw ApplicationErrors.conflict(
        'This scenario is already assigned to this tournament',
      );
    }
    if (existing) {
      existing.status = TournamentScenarioStatus.ASSIGNED;
      existing.assignedAt = new Date();
      return this.assignmentMapper.toResponseDto(
        await this.saveAssignment(existing),
      );
    }

    const assignment = this.assignmentMapper.toEntity(
      tournament,
      scenario,
    );
    return this.assignmentMapper.toResponseDto(
      await this.saveAssignment(assignment),
    );
  }

  /**
   * Retrieves every assignment, including withdrawn assignments.
   *
   * @returns All tournament-scenario assignments.
   */
  async findAll(): Promise<TournamentScenarioResponseDto[]> {
    const assignments = await this.assignmentRepository.find({
      relations: { tournament: true, scenario: true },
      order: { tournamentScenarioId: 'ASC' },
    });
    return this.assignmentMapper.toResponseDtoList(assignments);
  }

  /**
   * Retrieves an assignment by its identifier.
   *
   * @param id - Assignment identifier.
   * @returns The matching assignment.
   * @throws ApplicationError When the assignment does not exist.
   */
  async findOne(id: number): Promise<TournamentScenarioResponseDto> {
    return this.assignmentMapper.toResponseDto(await this.findAssignment(id));
  }

  /**
   * Lists active assignments for an existing tournament.
   *
   * @param tournamentId - Tournament identifier.
   * @returns Active scenario assignments for the tournament.
   * @throws ApplicationError When the tournament does not exist.
   */
  async findByTournament(
    tournamentId: number,
  ): Promise<TournamentScenarioResponseDto[]> {
    await this.findTournament(tournamentId);
    const assignments = await this.assignmentRepository.find({
      where: {
        tournament: { tournamentId },
        status: TournamentScenarioStatus.ASSIGNED,
      },
      relations: { tournament: true, scenario: true },
      order: { tournamentScenarioId: 'ASC' },
    });
    return this.assignmentMapper.toResponseDtoList(assignments);
  }

  /**
   * Lists active tournament assignments for an existing scenario.
   *
   * @param scenarioId - Scenario identifier.
   * @returns Active tournament assignments for the scenario.
   * @throws ApplicationError When the scenario does not exist.
   */
  async findByScenario(
    scenarioId: number,
  ): Promise<TournamentScenarioResponseDto[]> {
    await this.findScenario(scenarioId);
    const assignments = await this.assignmentRepository.find({
      where: {
        scenario: { scenarioId },
        status: TournamentScenarioStatus.ASSIGNED,
      },
      relations: { tournament: true, scenario: true },
      order: { tournamentScenarioId: 'ASC' },
    });
    return this.assignmentMapper.toResponseDtoList(assignments);
  }

  /**
   * Withdraws a scenario from a tournament while preserving the assignment.
   *
   * @param id - Assignment identifier.
   * @returns The updated assignment.
   * @throws ApplicationError When the assignment is already withdrawn.
   */
  async withdraw(id: number): Promise<TournamentScenarioResponseDto> {
    const assignment = await this.findAssignment(id);
    if (assignment.status === TournamentScenarioStatus.WITHDRAWN) {
      throw ApplicationErrors.conflict(
        'This scenario assignment has already been withdrawn',
      );
    }
    assignment.status = TournamentScenarioStatus.WITHDRAWN;
    return this.assignmentMapper.toResponseDto(
      await this.saveAssignment(assignment),
    );
  }

  /**
   * Permanently deletes an assignment without deleting its related resources.
   *
   * @param id - Assignment identifier.
   * @returns A confirmation message.
   * @throws ApplicationError When the assignment does not exist.
   */
  async remove(id: number): Promise<{ message: string }> {
    const assignment = await this.findAssignment(id);
    if (assignment.status !== TournamentScenarioStatus.WITHDRAWN) {
      throw ApplicationErrors.conflict(
        'Withdraw the scenario assignment before permanently deleting it',
      );
    }
    await this.assignmentRepository.remove(assignment);
    return { message: `Tournament-scenario assignment #${id} deleted successfully` };
  }

  /**
   * Retrieves a tournament-scenario assignment and its related entities.
   *
   * @param id - Assignment identifier.
   * @returns The matching assignment.
   * @throws ApplicationError When the assignment does not exist.
   */
  private async findAssignment(id: number): Promise<TournamentScenario> {
    const assignment = await this.assignmentRepository.findOne({
      where: { tournamentScenarioId: id },
      relations: { tournament: true, scenario: true },
    });
    if (!assignment) {
      throw ApplicationErrors.notFound(
        `Tournament-scenario assignment with id ${id} not found`,
      );
    }
    return assignment;
  }

  /**
   * Finds an assignment for a tournament and scenario pair.
   *
   * @param tournamentId - Tournament identifier.
   * @param scenarioId - Scenario identifier.
   * @returns The existing assignment or null.
   */
  private async findByPair(
    tournamentId: number,
    scenarioId: number,
  ): Promise<TournamentScenario | null> {
    return this.assignmentRepository.findOne({
      where: {
        tournament: { tournamentId },
        scenario: { scenarioId },
      },
      relations: { tournament: true, scenario: true },
    });
  }

  /**
   * Retrieves an existing tournament.
   *
   * @param id - Tournament identifier.
   * @returns The matching tournament.
   * @throws ApplicationError When the tournament does not exist.
   */
  private async findTournament(id: number): Promise<Tournament> {
    const tournament = await this.tournamentRepository.findOne({
      where: { tournamentId: id },
    });
    if (!tournament) {
      throw ApplicationErrors.notFound(`Tournament with id ${id} not found`);
    }
    return tournament;
  }

  /**
   * Retrieves an existing scenario.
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
   * Saves an assignment and translates unique-key races to a conflict.
   *
   * @param assignment - Assignment to persist.
   * @returns The saved assignment with its references.
   * @throws ApplicationError When a concurrent request creates a duplicate.
   */
  private async saveAssignment(
    assignment: TournamentScenario,
  ): Promise<TournamentScenario> {
    try {
      const saved = await this.assignmentRepository.save(assignment);
      return this.findAssignment(saved.tournamentScenarioId);
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict(
          'This scenario is already assigned to this tournament',
        );
      }
      throw error;
    }
  }
}
