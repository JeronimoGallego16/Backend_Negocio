import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { Match } from '../matches/entities/match.entity';
import { Ball } from './entities/ball.entity';
import { BallsService } from './balls.service';

describe('BallsService', () => {
  const balls = {
    findOneBy: jest.fn<Repository<Ball>['findOneBy']>(),
    insert: jest.fn<Repository<Ball>['insert']>(),
  };
  const matches = { existsBy: jest.fn<Repository<Match>['existsBy']>() };
  const service = new BallsService(
    balls as unknown as Repository<Ball>,
    matches as unknown as Repository<Match>,
  );

  beforeEach(() => jest.resetAllMocks());

  it('creates a ball for an existing match', async () => {
    const ball = Object.assign(new Ball(), {
      ballId: 5,
      matchId: 7,
      isActive: true,
    });
    matches.existsBy.mockResolvedValue(true);
    balls.findOneBy.mockResolvedValue(ball);

    await expect(service.create(7)).resolves.toEqual(ball);
    expect(balls.insert).toHaveBeenCalledWith({ matchId: 7, isActive: true });
  });

  it('rejects a nonexistent match', async () => {
    matches.existsBy.mockResolvedValue(false);
    await expect(service.create(7)).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
    expect(balls.insert).not.toHaveBeenCalled();
  });

  it('rejects a concurrent duplicate ball', async () => {
    matches.existsBy.mockResolvedValue(true);
    balls.insert.mockRejectedValue({ code: 'ER_DUP_ENTRY' });
    await expect(service.create(7)).rejects.toMatchObject({
      code: ApplicationErrorCode.CONFLICT,
    });
  });

  it('reports a missing ball', async () => {
    balls.findOneBy.mockResolvedValue(null);
    await expect(service.findByMatch(7)).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
  });
});
