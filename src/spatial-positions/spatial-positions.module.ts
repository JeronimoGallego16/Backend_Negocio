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
import { Phase } from '../phases/entities/phase.entity';
import { Team } from '../teams/entities/team.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { TrackingController } from './tracking.controller';
import { TrackingService } from './tracking.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([SpatialPosition, Ball, Phase, Team, Tournament]),
    MatchesModule,
    PlayerTeamsModule,
  ],
  controllers: [SpatialPositionsController, TrackingController],
  providers: [SpatialPositionsService, PositionsGateway, SecurityGuard, TrackingService],
  exports: [SpatialPositionsService],
})
export class SpatialPositionsModule {}
