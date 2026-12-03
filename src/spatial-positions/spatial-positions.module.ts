import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ball } from '../balls/entities/ball.entity';
import { MatchesModule } from '../matches/matches.module';
import { PlayerTeamsModule } from '../player-teams/player-teams.module';
import { SpatialPosition } from './entities/spatial-position.entity';
import { SpatialPositionsService } from './spatial-positions.service';
import { SecurityGuard } from '../common/guards/security.guard';
import { PositionsGateway } from './positions.gateway';
import { SpatialPositionsController } from './spatial-positions.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([SpatialPosition, Ball]),
    MatchesModule,
    PlayerTeamsModule,
  ],
  controllers: [SpatialPositionsController],
  providers: [SpatialPositionsService, PositionsGateway, SecurityGuard],
  exports: [SpatialPositionsService],
})
export class SpatialPositionsModule {}
