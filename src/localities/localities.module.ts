import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { Locality } from './entities/locality.entity';
import { LocalityMapper } from './mappers/locality.mapper';
import { LocalitiesController } from './localities.controller';
import { LocalitiesService } from './localities.service';

/**
 * NestJS module for the localities domain.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Locality, Scenario])],
  controllers: [LocalitiesController],
  providers: [LocalitiesService, LocalityMapper],
  exports: [LocalitiesService],
})
export class LocalitiesModule {}
