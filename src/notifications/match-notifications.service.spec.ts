import { jest } from '@jest/globals';
import { MatchNotificationEventType } from './dto/match-notification.dto';
import { MatchNotificationAudienceService } from './match-notification-audience.service';
import { MatchNotificationsDispatcher } from './match-notifications.dispatcher';
import { MatchNotificationsService } from './match-notifications.service';

describe('MatchNotificationsService', () => {
  it('includes team names and annotation text in annotation event context', async () => {
    const audienceService = {
      getMatchTicketHoldersAudience: jest.fn().mockResolvedValue({
        recipientUserIds: [17],
      }),
    } as unknown as MatchNotificationAudienceService;
    const dispatcher = {
      dispatch: jest.fn().mockResolvedValue(undefined),
    } as unknown as MatchNotificationsDispatcher;
    const service = new MatchNotificationsService(audienceService, dispatcher);

    await service.notifyAnnotationRegistered({
      matchId: 12,
      homeTeamId: 1,
      awayTeamId: 2,
      homeTeamName: 'Local',
      awayTeamName: 'Visitante',
      annotationId: 10,
      annotationText: 'Gol',
    });

    expect(dispatcher.dispatch).toHaveBeenCalledWith({
      eventType: MatchNotificationEventType.ANNOTATION_REGISTERED,
      matchId: 12,
      recipientUserIds: [17],
      context: {
        homeTeamId: 1,
        awayTeamId: 2,
        homeTeamName: 'Local',
        awayTeamName: 'Visitante',
        annotationId: 10,
        annotationText: 'Gol',
      },
    });
  });
});
