import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FanTeam } from '../entities/fan-team.entity';

/**
 * Handles database queries and persistence for fan-team associations.
 */
@Injectable()
export class FanTeamsRepository {
  /**
   * Creates the fan-teams repository.
   *
   * @param fanTeams - TypeORM repository for fan-team associations.
   */
  constructor(
    @InjectRepository(FanTeam)
    private readonly fanTeams: Repository<FanTeam>,
  ) {}

  /**
   * Finds distinct fan identifiers associated with any of the specified teams.
   *
   * @param teamIds - Team identifiers.
   * @returns Raw distinct fan user identifiers.
   */
  findFanUserIdsByTeams(teamIds: number[]): Promise<Array<{ userId: string }>> {
    return this.fanTeams
      .createQueryBuilder('fanTeam')
      .innerJoin('fanTeam.team', 'team')
      .innerJoin('fanTeam.fan', 'fan')
      .select('DISTINCT fan.userId', 'userId')
      .where('team.teamId IN (:...teamIds)', { teamIds })
      .getRawMany<{ userId: string }>();
  }

}
