import { jest } from '@jest/globals';
import { EntityManager, Repository } from 'typeorm';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { MatchResponseDto } from '../matches/dto/match-response.dto';
import { MatchesService } from '../matches/matches.service';
import { PlayerTeamsService } from '../player-teams/player-teams.service';
import { Ball } from '../balls/entities/ball.entity';
import { SpatialPosition } from './entities/spatial-position.entity';
import { SpatialPositionsService } from './spatial-positions.service';

describe('SpatialPositionsService', () => {
  const positions = {
    save: jest.fn<
      (position: Partial<SpatialPosition>) => Promise<SpatialPosition>
    >(),
    find: jest.fn<Repository<SpatialPosition>['find']>(),
    findOne: jest.fn<Repository<SpatialPosition>['findOne']>(),
  };
  const balls = { findOneBy: jest.fn<Repository<Ball>['findOneBy']>() };
  const matches = { findOne: jest.fn<MatchesService['findOne']>() };
  const playerTeams = {
    belongsToTeam: jest.fn<PlayerTeamsService['belongsToTeam']>(),
  };
  const manager = {
    transaction: async <T>(callback: (manager: EntityManager) => Promise<T>): Promise<T> =>
      callback({
        findOne: async () => matches.findOne(7),
        getRepository: () => positions,
      } as unknown as EntityManager),
  };
  Object.assign(positions, { manager });
  const service = new SpatialPositionsService(
    positions as unknown as Repository<SpatialPosition>,
    balls as unknown as Repository<Ball>,
    matches as unknown as MatchesService,
    playerTeams as unknown as PlayerTeamsService,
  );
  const match = Object.assign(new MatchResponseDto(), {
    matchId: 7,
    state: 'ACTIVE',
    homeTeamId: 1,
    awayTeamId: 2,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    matches.findOne.mockResolvedValue(match);
    positions.save.mockImplementation(async (position) =>
      Object.assign(new SpatialPosition(), position),
    );
  });

  it('rejects invalid coordinates and identifiers without saving', async () => {
    for (const dto of [
      { matchId: 7, x: -1, y: 1, ballId: 5 },
      { matchId: 7, x: 1, y: 101, playerId: 2 },
      { matchId: 7, x: 1, y: 2 },
      { matchId: 7, x: 1, y: 2, ballId: 5, playerId: 2 },
    ]) {
      await expect(service.create(dto)).rejects.toMatchObject({
        code: ApplicationErrorCode.INVALID_INPUT,
      });
    }
    expect(positions.save).not.toHaveBeenCalled();
  });

  it('rejects a ball belonging to another match', async () => {
    balls.findOneBy.mockResolvedValue(null);
    await expect(
      service.create({ matchId: 7, ballId: 5, x: 1, y: 2 }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(positions.save).not.toHaveBeenCalled();
  });

  it('rejects positions when the match is not active', async () => {
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), {
      ...match, state: 'FINISHED',
    }));
    await expect(service.create({ matchId: 7, ballId: 5, x: 1, y: 2 }))
      .rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(positions.save).not.toHaveBeenCalled();
  });

  it('does not save any batch positions if one target is invalid', async () => {
    balls.findOneBy.mockResolvedValue(Object.assign(new Ball(), { ballId: 5 }));
    playerTeams.belongsToTeam.mockResolvedValue(false);
    await expect(service.createBatch([
      { matchId: 7, ballId: 5, x: 1, y: 2 },
      { matchId: 7, playerId: 3, x: 3, y: 4 },
    ])).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(positions.save).not.toHaveBeenCalled();
  });

  it('saves a ball position only after validating its match', async () => {
    balls.findOneBy.mockResolvedValue(
      Object.assign(new Ball(), { ballId: 5, matchId: 7 }),
    );
    await expect(
      service.create({ matchId: 7, ballId: 5, x: 0, y: 100 }),
    ).resolves.toMatchObject({
      matchId: 7,
      ballId: 5,
      playerId: null,
      x: 0,
      y: 100,
    });
  });

  it('checks current player membership of either team', async () => {
    playerTeams.belongsToTeam
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    await expect(
      service.create({ matchId: 7, playerId: 3, x: 15, y: 42 }),
    ).resolves.toMatchObject({ playerId: 3, ballId: null });
    expect(playerTeams.belongsToTeam).toHaveBeenCalledTimes(2);
  });

  it('rejects a player outside the match teams', async () => {
    playerTeams.belongsToTeam.mockResolvedValue(false);
    await expect(
      service.create({ matchId: 7, playerId: 3, x: 15, y: 42 }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(positions.save).not.toHaveBeenCalled();
  });

  it('rejects ambiguous filters and requires an entity for latest', async () => {
    await expect(
      service.findByMatch(7, { ballId: 5, playerId: 3 }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    await expect(service.findLatest(7, {})).rejects.toMatchObject({
      code: ApplicationErrorCode.INVALID_INPUT,
    });
    expect(positions.find).not.toHaveBeenCalled();
    expect(positions.findOne).not.toHaveBeenCalled();
  });

  it('sorts latest deterministically and reports an absent position', async () => {
    positions.findOne.mockResolvedValue(null);
    await expect(service.findLatest(7, { ballId: 5 })).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
    expect(positions.findOne).toHaveBeenCalledWith({
      where: { matchId: 7, ballId: 5 },
      order: { recordedAt: 'DESC', positionId: 'DESC' },
    });
  });
});
