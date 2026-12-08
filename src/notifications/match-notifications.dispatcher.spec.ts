import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { MatchNotificationEventType } from './dto/match-notification.dto';

const postMock = jest.fn();
jest.unstable_mockModule('axios', () => ({
  default: { post: postMock },
}));

const { MatchNotificationsDispatcher } = await import('./match-notifications.dispatcher');

describe('MatchNotificationsDispatcher', () => {
  const configService = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        MS_SECURITY: 'http://localhost:8181',
        INTERNAL_SERVICE_TOKEN: 'secret',
        NOTIFICATIONS_DISPATCH_ENABLED: 'true',
      };
      return values[key];
    }),
  };

  beforeEach(() => {
    postMock.mockReset();
  });

  it('posts dispatch payload to security internal endpoint', async () => {
    postMock.mockResolvedValue({ status: 202 });
    const dispatcher = new MatchNotificationsDispatcher(configService as unknown as ConfigService);

    await dispatcher.dispatch({
      eventType: MatchNotificationEventType.MATCH_CREATED,
      matchId: 10,
      recipientUserIds: [17],
      context: { homeTeamId: 1, awayTeamId: 2 },
    });

    expect(postMock).toHaveBeenCalledWith(
      'http://localhost:8181/api/internal/notifications/match-event',
      expect.objectContaining({ matchId: 10, recipientUserIds: [17] }),
      expect.objectContaining({ headers: { 'X-Service-Token': 'secret' } }),
    );
  });

  it('swallows dispatch errors as best effort', async () => {
    postMock.mockRejectedValue(new Error('network'));
    const dispatcher = new MatchNotificationsDispatcher(configService as unknown as ConfigService);

    await expect(
      dispatcher.dispatch({
        eventType: MatchNotificationEventType.MATCH_RESULT_REGISTERED,
        matchId: 10,
        recipientUserIds: [17],
        context: {},
      }),
    ).resolves.toBeUndefined();
  });
});
