import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FanTeam } from '../fan-teams/entities/fan-team.entity';
import { Match } from '../matches/entities/match.entity';
import { Purchase } from '../purchases/entities/purchase.entity';
import { InternalMatchNotificationAudiencesController } from './internal-match-notification-audiences.controller';
import { MatchNotificationAudienceService } from './match-notification-audience.service';
import { MatchNotificationsDispatcher } from './match-notifications.dispatcher';
import { MatchNotificationsService } from './match-notifications.service';

/**
 * NestJS module for match notification audience resolution and dispatch.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Purchase, FanTeam, Match])],
  controllers: [InternalMatchNotificationAudiencesController],
  providers: [
    MatchNotificationAudienceService,
    MatchNotificationsDispatcher,
    MatchNotificationsService,
  ],
  exports: [MatchNotificationsService, MatchNotificationAudienceService],
})
export class NotificationsModule {}
