import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { Annotation } from '../annotations/entities/annotation.entity';
import { ApplicationError } from '../common/errors/application-error';
import { Phase } from '../phases/entities/phase.entity';
import { GroupPhase } from '../phases/entities/group-phase.entity';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { Team } from '../teams/entities/team.entity';
import { TeamSport } from '../team-sports/entities/team-sport.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { Match } from './entities/match.entity';
import { MatchMapper } from './mappers/match.mapper';
import { MatchesService } from './matches.service';
import { MatchStateEvents } from './match-state-events';

describe('Match scenario', () => {
  it('maps assigned and removed scenarios to the response', () => {
    const mapper = new MatchMapper();
    const match = mapper.toEntity({ scenarioId: 7 });
    expect(mapper.toResponseDto(match).scenarioId).toBe(7);
    mapper.mergeEntity(match, { scenarioId: null });
    expect(mapper.toResponseDto(match).scenarioId).toBeNull();
  });

  it('rejects assignment of a nonexistent scenario', async () => {
    const matchRepository = {
      findOne: jest.fn<() => Promise<Match | null>>(),
      save: jest.fn<(entity: Match) => Promise<Match>>(),
    };
    const scenarios = { findOneBy: jest.fn<() => Promise<Scenario | null>>() };
    matchRepository.findOne.mockResolvedValue(
      Object.assign(new Match(), { matchId: 1 }),
    );
    scenarios.findOneBy.mockResolvedValue(null);
    const service = new MatchesService(
      matchRepository as unknown as Repository<Match>,
      {} as Repository<Team>,
      {} as Repository<Phase>,
      {} as Repository<TeamSport>,
      {} as Repository<Tournament>,
      {} as Repository<Annotation>,
      scenarios as unknown as Repository<Scenario>,
      new MatchMapper(),
    );
    await expect(service.update(1, { scenarioId: 99 })).rejects.toBeInstanceOf(
      ApplicationError,
    );
    expect(matchRepository.save).not.toHaveBeenCalled();
  });

  it('saves an existing scenario on a match', async () => {
    const match = Object.assign(new Match(), {
      matchId: 1,
      phaseId: 2,
      phase: Object.assign(new GroupPhase(), { phaseId: 2, tournamentId: 3 }),
      homeTeam: Object.assign(new Team(), { teamId: 4 }),
      awayTeam: Object.assign(new Team(), { teamId: 5 }),
      state: 'SCHEDULED',
      scenarioId: null,
    });
    const matches = {
      findOne: jest.fn<() => Promise<Match | null>>(),
      save: jest.fn<(entity: Match) => Promise<Match>>(),
    };
    const scenarios = { findOneBy: jest.fn<() => Promise<Scenario | null>>() };
    const tournaments = {
      findOne: jest.fn<() => Promise<{ sport: { sportId: number } } | null>>(),
    };
    const teamSports = { findOne: jest.fn<() => Promise<TeamSport | null>>() };
    matches.findOne.mockResolvedValue(match);
    matches.save.mockImplementation(async (entity: Match) => entity);
    scenarios.findOneBy.mockResolvedValue(
      Object.assign(new Scenario(), { scenarioId: 7 }),
    );
    tournaments.findOne.mockResolvedValue({ sport: { sportId: 1 } });
    teamSports.findOne.mockResolvedValue(new TeamSport());
    const events = new MatchStateEvents();
    const changed = jest.fn();
    events.on('changed', changed);
    const service = new MatchesService(
      matches as unknown as Repository<Match>,
      {} as Repository<Team>,
      {} as Repository<Phase>,
      teamSports as unknown as Repository<TeamSport>,
      tournaments as unknown as Repository<Tournament>,
      {} as Repository<Annotation>,
      scenarios as unknown as Repository<Scenario>,
      new MatchMapper(),
      events,
    );
    await expect(service.update(1, { scenarioId: 7 })).resolves.toMatchObject({
      scenarioId: 7,
    });
    expect(matches.save).toHaveBeenCalledWith(
      expect.objectContaining({ scenarioId: 7 }),
    );
    await service.update(1, { state: 'ACTIVE' });
    expect(changed).toHaveBeenCalledWith(1, 'ACTIVE');
  });

  it('announces a finished result only after saving it', async () => {
    const match = Object.assign(new Match(), {
      matchId: 7, state: 'ACTIVE',
      phase: Object.assign(new GroupPhase(), { phaseId: 2, tournamentId: 3 }),
      homeTeam: Object.assign(new Team(), { teamId: 4 }),
      awayTeam: Object.assign(new Team(), { teamId: 5 }),
    });
    const matches = {
      findOne: jest.fn<() => Promise<Match | null>>().mockResolvedValue(match),
      save: jest.fn<(entity: Match) => Promise<Match>>().mockImplementation(async (entity) => entity),
    };
    const events = new MatchStateEvents();
    const changed = jest.fn();
    events.on('changed', changed);
    const service = new MatchesService(
      matches as unknown as Repository<Match>,
      {} as Repository<Team>, {} as Repository<Phase>, {} as Repository<TeamSport>,
      {} as Repository<Tournament>, {} as Repository<Annotation>, {} as Repository<Scenario>,
      new MatchMapper(), events,
    );
    await service.registerResult(7, { homeScore: 1, awayScore: 0 });
    expect(matches.save).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(7, 'FINISHED');
  });
});
