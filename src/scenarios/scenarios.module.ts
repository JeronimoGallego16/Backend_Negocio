import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TournamentScenario } from '../tournament-scenarios/entities/tournament-scenario.entity';
import { Locality } from '../localities/entities/locality.entity';
import { Scenario } from './entities/scenario.entity';
import { ScenarioMapper } from './mappers/scenario.mapper';
import { ScenariosController } from './scenarios.controller';
import { ScenariosService } from './scenarios.service';

/**
 * NestJS module for the scenarios domain.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Scenario, TournamentScenario, Locality])],
  controllers: [ScenariosController],
  providers: [ScenariosService, ScenarioMapper],
  exports: [ScenariosService],
})
export class ScenariosModule {}
