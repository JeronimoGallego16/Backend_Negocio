import { jest } from '@jest/globals';
import { MatchNotificationAudienceService } from './match-notification-audience.service';
import { MatchNotificationEventType } from './dto/match-notification.dto';

describe('MatchNotificationAudienceService', () => {
  const purchaseQb = {
    select: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(),
  };
  const fanTeamQb = {
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(),
  };
  const purchaseRepository = { createQueryBuilder: jest.fn(() => purchaseQb) };
  const fanTeamRepository = { createQueryBuilder: jest.fn(() => fanTeamQb) };
  const matchRepository = { findOne: jest.fn() };

  const service = new MatchNotificationAudienceService(
    purchaseRepository as never,
    fanTeamRepository as never,
    matchRepository as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.MATCH_NOTIFICATION_HISTORY_DAYS = '180';
  });

  it('resolves match-created audience from paid historical buyers and team followers', async () => {
    matchRepository.findOne.mockResolvedValue({
      matchId: 10,
      homeTeam: { teamId: 1 },
      awayTeam: { teamId: 2 },
    });
    purchaseQb.getRawMany.mockResolvedValue([{ userId: '17' }, { userId: '18' }, { userId: '17' }]);
    fanTeamQb.getRawMany.mockResolvedValue([{ userId: '18' }, { userId: '19' }]);

    await expect(service.getMatchCreatedAudience(10)).resolves.toEqual({
      eventType: MatchNotificationEventType.MATCH_CREATED,
      matchId: 10,
      recipientUserIds: [17, 18, 19],
    });
  });

  it('resolves ticket-holder audience from paid purchases for the match', async () => {
    matchRepository.findOne.mockResolvedValue({ matchId: 10, homeTeam: null, awayTeam: null });
    purchaseQb.getRawMany.mockResolvedValue([{ userId: '21' }, { userId: '21' }]);

    await expect(service.getMatchTicketHoldersAudience(10)).resolves.toEqual({
      eventType: MatchNotificationEventType.MATCH_TICKET_HOLDERS,
      matchId: 10,
      recipientUserIds: [21],
    });
  });
});
