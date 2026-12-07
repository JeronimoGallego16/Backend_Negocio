import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fan } from '../fans/entities/fan.entity';
import { Team } from '../teams/entities/team.entity';
import { FanTeam } from './entities/fan-team.entity';
import { FanTeamsController } from './fan-teams.controller';
import { FanTeamsService } from './fan-teams.service';
import { FanTeamMapper } from './mappers/fan-team.mapper';

/**
 * NestJS module for fan-team associations.
 */
@Module({
  imports: [TypeOrmModule.forFeature([FanTeam, Fan, Team])],
  controllers: [FanTeamsController],
  providers: [FanTeamsService, FanTeamMapper],
  exports: [FanTeamsService, FanTeamMapper],
})
export class FanTeamsModule {}
