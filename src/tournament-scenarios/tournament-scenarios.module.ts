import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { TournamentScenario } from './entities/tournament-scenario.entity';
import { TournamentScenarioMapper } from './mappers/tournament-scenario.mapper';
import { TournamentScenariosController } from './tournament-scenarios.controller';
import { TournamentScenariosService } from './tournament-scenarios.service';

/**
 * NestJS module for tournament-scenario assignments.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([TournamentScenario, Tournament, Scenario]),
  ],
  controllers: [TournamentScenariosController],
  providers: [TournamentScenariosService, TournamentScenarioMapper],
  exports: [TournamentScenariosService],
})
export class TournamentScenariosModule {}
