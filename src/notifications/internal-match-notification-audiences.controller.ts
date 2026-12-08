import { Controller, Get, Param, ParseIntPipe, UseGuards } from '@nestjs/common';
import { ServiceRoute } from '../common/guards/service-token.guard';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import { NotificationAudienceResponseDto } from './dto/match-notification.dto';
import { MatchNotificationAudienceService } from './match-notification-audience.service';

/**
 * Internal HTTP endpoints for resolving match notification audiences.
 */
@Controller('internal/notification-audiences/matches')
@ServiceRoute()
@UseGuards(ServiceTokenGuard)
export class InternalMatchNotificationAudiencesController {
  /**
   * Creates the internal match notification audiences controller.
   *
   * @param audienceService - Service used to resolve audiences.
   */
  constructor(
    private readonly audienceService: MatchNotificationAudienceService,
  ) {}

  /**
   * Resolves the audience for a match-created notification.
   *
   * @param matchId - Match identifier.
   * @returns The match-created audience.
   */
  @Get(':matchId/match-created')
  getMatchCreatedAudience(
    @Param('matchId', ParseIntPipe) matchId: number,
  ): Promise<NotificationAudienceResponseDto> {
    return this.audienceService.getMatchCreatedAudience(matchId);
  }

  /**
   * Resolves the paid ticket-holder audience for a match.
   *
   * @param matchId - Match identifier.
   * @returns The match ticket-holder audience.
   */
  @Get(':matchId/ticket-holders')
  getMatchTicketHoldersAudience(
    @Param('matchId', ParseIntPipe) matchId: number,
  ): Promise<NotificationAudienceResponseDto> {
    return this.audienceService.getMatchTicketHoldersAudience(matchId);
  }
}
