import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { Annotation } from '../annotations/entities/annotation.entity';
import { AnnotationResponseDto } from '../annotations/dto/annotation-response.dto';
import { ApplicationError } from '../common/errors/application-error';
import { Phase } from '../phases/entities/phase.entity';
import { GroupPhase } from '../phases/entities/group-phase.entity';
import { Scenario } from '../scenarios/entities/scenario.entity';
import { Team } from '../teams/entities/team.entity';
import { TeamSport } from '../team-sports/entities/team-sport.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import { MatchNotificationsService } from '../notifications/match-notifications.service';
import { Match, MatchState } from './entities/match.entity';
import { MatchMapper } from './mappers/match.mapper';
import { MatchesService } from './matches.service';
import { MatchStateEvents } from './match-state-events';
import { MatchResponseDto } from './dto/match-response.dto';

function notificationsMock() {
  return {
    notifyMatchCreated: jest.fn<MatchNotificationsService['notifyMatchCreated']>().mockResolvedValue(undefined),
    notifyAnnotationRegistered: jest.fn<MatchNotificationsService['notifyAnnotationRegistered']>().mockResolvedValue(undefined),
    notifyMatchResultRegistered: jest.fn<MatchNotificationsService['notifyMatchResultRegistered']>().mockResolvedValue(undefined),
  };
}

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
      notificationsMock() as unknown as MatchNotificationsService,
      new MatchStateEvents(),
    );
    await expect(service.update(1, { scenarioId: 99 })).rejects.toBeInstanceOf(
      ApplicationError,
    );
    expect(matchRepository.save).not.toHaveBeenCalled();
  });

  it('sends the creation notification after saving a match', async () => {
    const home = Object.assign(new Team(), { teamId: 4, name: 'Home' });
    const away = Object.assign(new Team(), { teamId: 5, name: 'Away' });
    const teams = {
      findOne: jest.fn<() => Promise<Team | null>>()
        .mockResolvedValueOnce(home).mockResolvedValueOnce(away)
        .mockResolvedValueOnce(home).mockResolvedValueOnce(away),
    };
    const matches = {
      save: jest.fn<(entity: Match) => Promise<Match>>()
        .mockImplementation(async (entity) => Object.assign(entity, { matchId: 7 })),
    };
    const phases = {
      findOne: jest.fn<() => Promise<Phase | null>>().mockResolvedValue(
        Object.assign(new GroupPhase(), { phaseId: 2, tournamentId: 3 }),
      ),
    };
    const tournaments = {
      findOne: jest.fn<() => Promise<{ sport: { sportId: number } } | null>>()
        .mockResolvedValue({ sport: { sportId: 1 } }),
    };
    const teamSports = {
      findOne: jest.fn<() => Promise<TeamSport | null>>().mockResolvedValue(new TeamSport()),
    };
    const notifications = notificationsMock();
    const service = new MatchesService(
      matches as unknown as Repository<Match>,
      teams as unknown as Repository<Team>,
      phases as unknown as Repository<Phase>,
      teamSports as unknown as Repository<TeamSport>,
      tournaments as unknown as Repository<Tournament>,
      {} as Repository<Annotation>,
      {} as Repository<Scenario>,
      new MatchMapper(),
      notifications as unknown as MatchNotificationsService,
      new MatchStateEvents(),
    );

    await expect(service.create({
      duration: '90', state: MatchState.PROGRAMMED, phaseId: 2,
      homeTeamId: 4, awayTeamId: 5,
    })).resolves.toMatchObject({ matchId: 7 });
    expect(notifications.notifyMatchCreated).toHaveBeenCalledWith({
      matchId: 7, homeTeamId: 4, awayTeamId: 5, homeTeamName: 'Home', awayTeamName: 'Away',
    });
    expect(matches.save.mock.invocationCallOrder[0]).toBeLessThan(
      notifications.notifyMatchCreated.mock.invocationCallOrder[0],
    );
  });

  it('sends annotation text and resolved team names in the notification', async () => {
    const teams = {
      findOne: jest.fn<() => Promise<Team | null>>()
        .mockResolvedValueOnce(Object.assign(new Team(), { name: 'Home' }))
        .mockResolvedValueOnce(Object.assign(new Team(), { name: 'Away' })),
    };
    const notifications = notificationsMock();
    const service = new MatchesService(
      {} as Repository<Match>,
      teams as unknown as Repository<Team>,
      {} as Repository<Phase>,
      {} as Repository<TeamSport>,
      {} as Repository<Tournament>,
      {} as Repository<Annotation>,
      {} as Repository<Scenario>,
      new MatchMapper(),
      notifications as unknown as MatchNotificationsService,
      new MatchStateEvents(),
    );

    await service.notifyAnnotationRegistered(
      Object.assign(new MatchResponseDto(), {
        matchId: 7,
        homeTeamId: 4,
        awayTeamId: 5,
      }),
      Object.assign(new AnnotationResponseDto(), {
        annotationId: 13,
        type: 'Gol',
      }),
    );

    expect(notifications.notifyAnnotationRegistered).toHaveBeenCalledWith({
      matchId: 7,
      homeTeamId: 4,
      awayTeamId: 5,
      homeTeamName: 'Home',
      awayTeamName: 'Away',
      annotationId: 13,
      annotationText: 'Gol',
    });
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
    const notifications = notificationsMock();
    const teams = {
      findOne: jest.fn<() => Promise<Team | null>>().mockResolvedValue(
        Object.assign(new Team(), { name: 'Team' }),
      ),
    };
    const changed = jest.fn();
    events.on('changed', changed);
    const service = new MatchesService(
      matches as unknown as Repository<Match>,
      teams as unknown as Repository<Team>,
      {} as Repository<Phase>,
      teamSports as unknown as Repository<TeamSport>,
      tournaments as unknown as Repository<Tournament>,
      {} as Repository<Annotation>,
      scenarios as unknown as Repository<Scenario>,
      new MatchMapper(),
      notifications as unknown as MatchNotificationsService,
      events,
    );
    await expect(service.update(1, { scenarioId: 7 })).resolves.toMatchObject({
      scenarioId: 7,
    });
    expect(matches.save).toHaveBeenCalledWith(
      expect.objectContaining({ scenarioId: 7 }),
    );
    await service.update(1, { state: MatchState.ACTIVE });
    expect(changed).toHaveBeenCalledWith(1, 'ACTIVE');
    expect(notifications.notifyMatchCreated).toHaveBeenCalledTimes(2);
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
    const notifications = notificationsMock();
    const teams = {
      findOne: jest.fn<() => Promise<Team | null>>()
        .mockResolvedValueOnce(Object.assign(new Team(), { name: 'Home' }))
        .mockResolvedValueOnce(Object.assign(new Team(), { name: 'Away' })),
    };
    const changed = jest.fn();
    events.on('changed', changed);
    const service = new MatchesService(
      matches as unknown as Repository<Match>,
      teams as unknown as Repository<Team>, {} as Repository<Phase>, {} as Repository<TeamSport>,
      {} as Repository<Tournament>, {} as Repository<Annotation>, {} as Repository<Scenario>,
      new MatchMapper(), notifications as unknown as MatchNotificationsService, events,
    );
    await service.registerResult(7, { homeScore: 1, awayScore: 0 });
    expect(matches.save).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(7, 'FINISHED');
    expect(notifications.notifyMatchResultRegistered).toHaveBeenCalledWith({
      matchId: 7, homeTeamId: 4, awayTeamId: 5,
      homeTeamName: 'Home', awayTeamName: 'Away', homeScore: 1, awayScore: 0,
    });
    expect(matches.save.mock.invocationCallOrder[0]).toBeLessThan(changed.mock.invocationCallOrder[0]);
    expect(changed.mock.invocationCallOrder[0]).toBeLessThan(
      notifications.notifyMatchResultRegistered.mock.invocationCallOrder[0],
    );
  });
});
