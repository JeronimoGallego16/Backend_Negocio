import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { Team } from '../teams/entities/team.entity';
import { CreateFanTeamDto } from './dto/create-fan-team.dto';
import { FanTeamResponseDto } from './dto/fan-team-response.dto';
import { FanTeam } from './entities/fan-team.entity';
import { FanTeamMapper } from './mappers/fan-team.mapper';

/**
 * Business logic for managing associations between fans and teams of interest.
 */
@Injectable()
export class FanTeamsService {
  /**
   * Creates the fan-teams service.
   *
   * @param fanTeamRepository - Repository used for fan-team association persistence.
   * @param fanRepository - Repository used to validate fans.
   * @param teamRepository - Repository used to validate teams.
   * @param fanTeamMapper - Mapper for fan-team entities and DTOs.
   */
  constructor(
    @InjectRepository(FanTeam)
    private readonly fanTeamRepository: Repository<FanTeam>,
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(Team)
    private readonly teamRepository: Repository<Team>,
    private readonly fanTeamMapper: FanTeamMapper,
  ) {}

  /**
   * Associates an authenticated active fan with an existing team.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param dto - Team association data.
   * @returns The created fan-team association.
   * @throws ApplicationError When the fan or team is missing, the fan is inactive, or the association exists.
   */
  async create(
    fanUserId: number,
    dto: CreateFanTeamDto,
  ): Promise<FanTeamResponseDto> {
    const fan = await this.findActiveFan(fanUserId);
    const team = await this.findTeam(dto.teamId);

    if (await this.existsByFanAndTeam(fan.userId, team.teamId)) {
      throw ApplicationErrors.conflict(
        'The fan is already associated with this team',
      );
    }

    const association = this.fanTeamMapper.toEntity(fan, team);
    const saved = await this.saveAssociation(association);
    return this.findOne(saved.fanTeamId);
  }

  /**
   * Retrieves the teams associated with a registered fan.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @returns Team associations for the fan.
   * @throws ApplicationError When the fan does not exist.
   */
  async findTeamsByFan(fanUserId: number): Promise<FanTeamResponseDto[]> {
    const fan = await this.findFan(fanUserId);
    const associations = await this.fanTeamRepository.find({
      where: { fan: { userId: fan.userId } },
      relations: { fan: true, team: true },
      order: { fanTeamId: 'ASC' },
    });
    return this.fanTeamMapper.toResponseDtoList(associations);
  }

  /**
   * Retrieves the fans associated with an existing team.
   *
   * @param teamId - Team identifier.
   * @returns Fan associations for the team.
   * @throws ApplicationError When the team does not exist.
   */
  async findFansByTeam(teamId: number): Promise<FanTeamResponseDto[]> {
    const team = await this.findTeam(teamId);
    const associations = await this.fanTeamRepository.find({
      where: { team: { teamId: team.teamId } },
      relations: { fan: true, team: true },
      order: { fanTeamId: 'ASC' },
    });
    return this.fanTeamMapper.toResponseDtoList(associations);
  }

  /**
   * Removes a fan-team association without deleting the fan or the team.
   *
   * @param fanUserId - Authenticated fan identifier.
   * @param teamId - Team identifier.
   * @returns A confirmation message after deleting the association.
   * @throws ApplicationError When the fan, team, or association does not exist.
   */
  async remove(fanUserId: number, teamId: number): Promise<{ message: string }> {
    const fan = await this.findFan(fanUserId);
    const team = await this.findTeam(teamId);
    const association = await this.fanTeamRepository.findOne({
      where: { fan: { userId: fan.userId }, team: { teamId: team.teamId } },
      relations: { fan: true, team: true },
    });
    if (!association) {
      throw ApplicationErrors.notFound(
        `Fan ${fan.userId} is not associated with team ${team.teamId}`,
      );
    }

    await this.fanTeamRepository.remove(association);
    return { message: 'Team association removed successfully' };
  }

  /**
   * Retrieves a fan-team association by its identifier.
   *
   * @param id - Fan-team association identifier.
   * @returns The matching fan-team association.
   * @throws ApplicationError When the association does not exist.
   */
  private async findOne(id: number): Promise<FanTeamResponseDto> {
    const association = await this.fanTeamRepository.findOne({
      where: { fanTeamId: id },
      relations: { fan: true, team: true },
    });
    if (!association) {
      throw ApplicationErrors.notFound(
        `Fan-team association with id ${id} not found`,
      );
    }
    return this.fanTeamMapper.toResponseDto(association);
  }

  /**
   * Retrieves a registered fan.
   *
   * @param fanUserId - Fan identifier.
   * @returns The matching fan.
   * @throws ApplicationError When the fan does not exist.
   */
  private async findFan(fanUserId: number): Promise<Fan> {
    const fan = await this.fanRepository.findOne({
      where: { userId: String(fanUserId) },
    });
    if (!fan) {
      throw ApplicationErrors.notFound(
        `Fan with id ${fanUserId} not found`,
      );
    }
    return fan;
  }

  /**
   * Retrieves a registered active fan.
   *
   * @param fanUserId - Fan identifier.
   * @returns The matching active fan.
   * @throws ApplicationError When the fan does not exist or is inactive.
   */
  private async findActiveFan(fanUserId: number): Promise<Fan> {
    const fan = await this.findFan(fanUserId);
    if (!fan.isActive) {
      throw ApplicationErrors.invalidInput(
        'The fan must be active to associate with a team',
      );
    }
    return fan;
  }

  /**
   * Retrieves an existing team.
   *
   * @param teamId - Team identifier.
   * @returns The matching team.
   * @throws ApplicationError When the team does not exist.
   */
  private async findTeam(teamId: number): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { teamId } });
    if (!team) {
      throw ApplicationErrors.notFound(`Team with id ${teamId} not found`);
    }
    return team;
  }

  /**
   * Checks whether a fan is already associated with a team.
   *
   * @param fanUserId - Fan identifier.
   * @param teamId - Team identifier.
   * @returns Whether the association already exists.
   */
  private async existsByFanAndTeam(
    fanUserId: string,
    teamId: number,
  ): Promise<boolean> {
    const association = await this.fanTeamRepository.findOne({
      where: { fan: { userId: fanUserId }, team: { teamId } },
    });
    return association !== null;
  }

  /**
   * Persists a fan-team association and translates duplicate-key conflicts.
   *
   * @param association - Fan-team association to persist.
   * @returns The persisted fan-team association.
   * @throws ApplicationError When a concurrent request creates a duplicate association.
   */
  private async saveAssociation(association: FanTeam): Promise<FanTeam> {
    try {
      return await this.fanTeamRepository.save(association);
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict(
          'The fan is already associated with this team',
        );
      }
      throw error;
    }
  }
}
