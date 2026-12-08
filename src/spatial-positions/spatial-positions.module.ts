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
import { BallsModule } from '../balls/balls.module';
import { InternalTrackingController } from './internal-tracking.controller';
import { TrackingTokenGuard } from './tracking-token.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([SpatialPosition, Ball, Phase, Team, Tournament]),
    MatchesModule,
    BallsModule,
    PlayerTeamsModule,
  ],
  controllers: [SpatialPositionsController, TrackingController, InternalTrackingController],
  providers: [SpatialPositionsService, PositionsGateway, SecurityGuard, TrackingService, TrackingTokenGuard],
  exports: [SpatialPositionsService],
})
export class SpatialPositionsModule {}
