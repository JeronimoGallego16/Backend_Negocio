import { jest } from '@jest/globals';
import { BallsService } from '../balls/balls.service';
import { InternalTrackingController } from './internal-tracking.controller';
import { PositionsGateway } from './positions.gateway';
import { TrackingService } from './tracking.service';

describe('Internal tracking preparation', () => {
  const snapshot = {
    matchId: 7, state: 'ACTIVE', sport: { sportId: 1, name: 'Fútbol' },
    teams: [{ teamId: 1, name: 'A' }, { teamId: 2, name: 'B' }],
    players: [], ball: null as { ballId: number; isActive: boolean } | null,
    positions: [],
  };
  const tracking = { snapshot: jest.fn<TrackingService['snapshot']>() };
  const balls = { create: jest.fn<BallsService['create']>() };
  const controller = new InternalTrackingController(
    {} as PositionsGateway, tracking as unknown as TrackingService, balls as unknown as BallsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('creates a missing ball and returns the restored snapshot', async () => {
    tracking.snapshot.mockResolvedValueOnce(snapshot).mockResolvedValueOnce({
      ...snapshot, ball: { ballId: 3, isActive: true },
    });
    await expect(controller.prepare(7)).resolves.toMatchObject({ ball: { ballId: 3 } });
    expect(balls.create).toHaveBeenCalledWith(7);
  });

  it('rejects a finished match without creating a ball', async () => {
    tracking.snapshot.mockResolvedValue({ ...snapshot, state: 'FINISHED' });
    await expect(controller.prepare(7)).rejects.toThrow('active match');
    expect(balls.create).not.toHaveBeenCalled();
  });
});
