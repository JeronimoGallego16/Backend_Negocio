import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { Ball } from '../balls/entities/ball.entity';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { MatchResponseDto } from '../matches/dto/match-response.dto';
import { MatchesService } from '../matches/matches.service';
import { Phase } from '../phases/entities/phase.entity';
import { PlayerTeamsService } from '../player-teams/player-teams.service';
import { Team } from '../teams/entities/team.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { SpatialPosition } from './entities/spatial-position.entity';
import { TrackingService } from './tracking.service';

describe('TrackingService', () => {
  const matches = { findOne: jest.fn<MatchesService['findOne']>() };
  const playerTeams = { findByTeam: jest.fn<PlayerTeamsService['findByTeam']>() };
  const phases = { findOneBy: jest.fn<Repository<Phase>['findOneBy']>() };
  const tournaments = { findOne: jest.fn<Repository<Tournament>['findOne']>() };
  const teams = { findOneBy: jest.fn<Repository<Team>['findOneBy']>() };
  const balls = { findOneBy: jest.fn<Repository<Ball>['findOneBy']>() };
  const positions = { findOne: jest.fn<Repository<SpatialPosition>['findOne']>() };
  const service = new TrackingService(
    matches as unknown as MatchesService, playerTeams as unknown as PlayerTeamsService,
    phases as unknown as Repository<Phase>, tournaments as unknown as Repository<Tournament>,
    teams as unknown as Repository<Team>, balls as unknown as Repository<Ball>,
    positions as unknown as Repository<SpatialPosition>,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), {
      matchId: 7, state: 'ACTIVE', phaseId: 1, homeTeamId: 2, awayTeamId: 3,
    }));
    phases.findOneBy.mockResolvedValue(Object.assign(new Phase(), { tournamentId: 4 }));
    tournaments.findOne.mockResolvedValue(Object.assign(new Tournament(), {
      sport: { sportId: 6, name: 'Fútbol' },
    }));
    teams.findOneBy.mockImplementation(async (filter) => {
      const teamId = typeof filter.teamId === 'number' ? filter.teamId : 0;
      return Object.assign(new Team(), { teamId, name: `Team ${teamId}` });
    });
    playerTeams.findByTeam.mockImplementation(async (teamId) => teamId === 2 ? [{
      playerId: 8, playerName: 'Ana Ruiz', teamId: 2, playerTeamId: 1,
      teamName: 'Team 2', startDate: '2025-01-01', endDate: null,
    }] : []);
    balls.findOneBy.mockResolvedValue(Object.assign(new Ball(), { ballId: 5, isActive: true }));
    positions.findOne.mockImplementation(async (options) =>
      'playerId' in (options.where ?? {}) ?
        Object.assign(new SpatialPosition(), { playerId: 8, positionId: 1 }) : null,
    );
  });

  it('loads current players and their latest saved positions with sport and teams', async () => {
    const snapshot = await service.snapshot(7);
    expect(snapshot.players).toEqual([{ playerId: 8, name: 'Ana Ruiz', teamId: 2 }]);
    expect(snapshot.sport.name).toBe('Fútbol');
    expect(snapshot.positions).toHaveLength(1);
    expect(playerTeams.findByTeam).toHaveBeenCalledWith(2, true);
    expect(playerTeams.findByTeam).toHaveBeenCalledWith(3, true);
    expect(positions.findOne).toHaveBeenCalledWith({
      where: { matchId: 7, playerId: 8 },
      order: { recordedAt: 'DESC', positionId: 'DESC' },
    });
  });

  it('reports a match without a phase instead of inventing a sport', async () => {
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), {
      matchId: 7, homeTeamId: 2, awayTeamId: 3,
    }));
    await expect(service.snapshot(7)).rejects.toMatchObject({
      code: ApplicationErrorCode.INVALID_INPUT,
    });
    expect(tournaments.findOne).not.toHaveBeenCalled();
  });
});
