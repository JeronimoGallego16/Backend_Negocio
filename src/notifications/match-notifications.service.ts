import { Injectable } from '@nestjs/common';
import { MatchNotificationEventType } from './dto/match-notification.dto';
import { MatchNotificationAudienceService } from './match-notification-audience.service';
import { MatchNotificationsDispatcher } from './match-notifications.dispatcher';

/**
 * Coordinates audience resolution and dispatch for match notification events.
 */
@Injectable()
export class MatchNotificationsService {
  /**
   * Creates the match notifications service.
   *
   * @param audienceService - Service used to resolve notification audiences.
   * @param dispatcher - Dispatcher used to send notification events.
   */
  constructor(
    private readonly audienceService: MatchNotificationAudienceService,
    private readonly dispatcher: MatchNotificationsDispatcher,
  ) {}

  /**
   * Notifies a match-created event.
   *
   * @param match - Created match data.
   * @returns A promise that resolves when the notification attempt completes.
   */
  async notifyMatchCreated(match: {
    matchId: number;
    homeTeamId: number | null;
    awayTeamId: number | null;
    homeTeamName?: string | null;
    awayTeamName?: string | null;
  }): Promise<void> {
    const audience = await this.audienceService.getMatchCreatedAudience(match.matchId);
    await this.dispatchIfNeeded({
      eventType: MatchNotificationEventType.MATCH_CREATED,
      matchId: match.matchId,
      recipientUserIds: audience.recipientUserIds,
      context: {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeTeamName: match.homeTeamName ?? null,
        awayTeamName: match.awayTeamName ?? null,
      },
    });
  }

  /**
   * Notifies an annotation-registered event.
   *
   * @param annotation - Match and annotation data to include in the event.
   * @returns A promise that resolves when the notification attempt completes.
   */
  async notifyAnnotationRegistered(annotation: {
    matchId: number;
    homeTeamId: number | null;
    awayTeamId: number | null;
    homeTeamName: string | null;
    awayTeamName: string | null;
    annotationId: number;
    annotationText: string;
  }): Promise<void> {
    const audience = await this.audienceService.getMatchTicketHoldersAudience(
      annotation.matchId,
    );
    await this.dispatchIfNeeded({
      eventType: MatchNotificationEventType.ANNOTATION_REGISTERED,
      matchId: annotation.matchId,
      recipientUserIds: audience.recipientUserIds,
      context: {
        homeTeamId: annotation.homeTeamId,
        awayTeamId: annotation.awayTeamId,
        homeTeamName: annotation.homeTeamName,
        awayTeamName: annotation.awayTeamName,
        annotationId: annotation.annotationId,
        annotationText: annotation.annotationText,
      },
    });
  }

  /**
   * Notifies a match-result-registered event.
   *
   * @param match - Finished match data.
   * @returns A promise that resolves when the notification attempt completes.
   */
  async notifyMatchResultRegistered(match: {
    matchId: number;
    homeTeamId: number | null;
    awayTeamId: number | null;
    homeTeamName?: string | null;
    awayTeamName?: string | null;
    homeScore?: number | null;
    awayScore?: number | null;
  }): Promise<void> {
    const audience = await this.audienceService.getMatchTicketHoldersAudience(match.matchId);
    await this.dispatchIfNeeded({
      eventType: MatchNotificationEventType.MATCH_RESULT_REGISTERED,
      matchId: match.matchId,
      recipientUserIds: audience.recipientUserIds,
      context: {
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        homeTeamName: match.homeTeamName ?? null,
        awayTeamName: match.awayTeamName ?? null,
        homeScore: match.homeScore ?? null,
        awayScore: match.awayScore ?? null,
      },
    });
  }

  private async dispatchIfNeeded(payload: {
    eventType: MatchNotificationEventType;
    matchId: number;
    recipientUserIds: number[];
    context: Record<string, unknown>;
  }): Promise<void> {
    if (payload.recipientUserIds.length === 0) {
      return;
    }
    await this.dispatcher.dispatch(payload);
  }
}
