import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Match } from './entities/match.entity';
import { Team } from '../teams/entities/team.entity';
import { MatchMapper } from './mappers/match.mapper';
import { Phase } from '../phases/entities/phase.entity';
import { MatchesController } from './matches.controller';
import { MatchesService } from './matches.service';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { TeamSport } from '../team-sports/entities/team-sport.entity';
import { Annotation } from '../annotations/entities/annotation.entity';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { MatchStateEvents } from './match-state-events';

/**
 * NestJS module for the matches domain.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Match,
      Team,
      Phase,
      TeamSport,
      Tournament,
      Annotation,
      Scenario,
    ]),
    NotificationsModule,
  ],
  controllers: [MatchesController],
  providers: [MatchesService, MatchMapper, MatchStateEvents],
  exports: [MatchesService, MatchStateEvents],
})
export class MatchesModule {}
