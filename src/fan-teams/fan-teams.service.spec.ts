import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { Team } from '../teams/entities/team.entity';
import { FanTeam } from './entities/fan-team.entity';
import { FanTeamsService } from './fan-teams.service';
import { FanTeamMapper } from './mappers/fan-team.mapper';
import { FanTeamsRepository } from './repositories/fan-teams.repository';

describe('FanTeamsService', () => {
  const fanTeamRepository = {
    find: jest.fn<Repository<FanTeam>['find']>(),
    findOne: jest.fn<Repository<FanTeam>['findOne']>(),
    save: jest.fn<Repository<FanTeam>['save']>(),
    remove: jest.fn<Repository<FanTeam>['remove']>(),
  };
  const fanRepository = {
    findOne: jest.fn<Repository<Fan>['findOne']>(),
  };
  const teamRepository = {
    findOne: jest.fn<Repository<Team>['findOne']>(),
  };
  const fanTeamsRepository = {
    findFanUserIdsByTeams: jest.fn(),
  };

  const service = new FanTeamsService(
    fanTeamRepository as unknown as Repository<FanTeam>,
    fanRepository as unknown as Repository<Fan>,
    teamRepository as unknown as Repository<Team>,
    fanTeamsRepository as unknown as FanTeamsRepository,
    new FanTeamMapper(),
  );

  const activeFan = Object.assign(new Fan(), { userId: '17', isActive: true });
  const team = Object.assign(new Team(), {
    teamId: 3,
    name: 'Sharks',
    category: 'Senior',
    sportId: 1,
  });

  beforeEach(() => jest.resetAllMocks());

  it('creates an association for an active fan and an existing team', async () => {
    const saved = Object.assign(new FanTeam(), {
      fanTeamId: 10,
      fan: activeFan,
      team,
    });
    const reloaded = Object.assign(new FanTeam(), {
      fanTeamId: 10,
      fan: activeFan,
      team,
    });
    fanRepository.findOne.mockResolvedValue(activeFan);
    teamRepository.findOne.mockResolvedValue(team);
    fanTeamRepository.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(reloaded);
    fanTeamRepository.save.mockResolvedValue(saved);

    await expect(service.create(17, { teamId: 3 })).resolves.toEqual({
      fanTeamId: 10,
      fanUserId: '17',
      teamId: 3,
      team: { teamId: 3, name: 'Sharks', category: 'Senior', sportId: 1 },
    });
  });

  it('rejects duplicate associations', async () => {
    fanRepository.findOne.mockResolvedValue(activeFan);
    teamRepository.findOne.mockResolvedValue(team);
    fanTeamRepository.findOne.mockResolvedValue(
      Object.assign(new FanTeam(), { fanTeamId: 1 }),
    );

    await expect(service.create(17, { teamId: 3 })).rejects.toMatchObject({
      code: ApplicationErrorCode.CONFLICT,
    });
    expect(fanTeamRepository.save).not.toHaveBeenCalled();
  });

  it('rejects associations when the fan does not exist', async () => {
    fanRepository.findOne.mockResolvedValue(null);

    await expect(service.create(17, { teamId: 3 })).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
  });

  it('rejects associations when the team does not exist', async () => {
    fanRepository.findOne.mockResolvedValue(activeFan);
    teamRepository.findOne.mockResolvedValue(null);

    await expect(service.create(17, { teamId: 3 })).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
  });

  it('rejects associations when the fan is inactive', async () => {
    fanRepository.findOne.mockResolvedValue(
      Object.assign(new Fan(), { userId: '17', isActive: false }),
    );

    await expect(service.create(17, { teamId: 3 })).rejects.toMatchObject({
      code: ApplicationErrorCode.INVALID_INPUT,
    });
  });

  it('lists teams associated with a fan', async () => {
    fanRepository.findOne.mockResolvedValue(activeFan);
    fanTeamRepository.find.mockResolvedValue([
      Object.assign(new FanTeam(), { fanTeamId: 10, fan: activeFan, team }),
    ]);

    await expect(service.findTeamsByFan(17)).resolves.toEqual([
      {
        fanTeamId: 10,
        fanUserId: '17',
        teamId: 3,
        team: { teamId: 3, name: 'Sharks', category: 'Senior', sportId: 1 },
      },
    ]);
  });

  it('lists fans associated with a team', async () => {
    teamRepository.findOne.mockResolvedValue(team);
    fanTeamRepository.find.mockResolvedValue([
      Object.assign(new FanTeam(), { fanTeamId: 10, fan: activeFan, team }),
    ]);

    await expect(service.findFansByTeam(3)).resolves.toEqual([
      {
        fanTeamId: 10,
        fanUserId: '17',
        teamId: 3,
        team: { teamId: 3, name: 'Sharks', category: 'Senior', sportId: 1 },
      },
    ]);
  });

  it('removes only the association', async () => {
    const association = Object.assign(new FanTeam(), {
      fanTeamId: 10,
      fan: activeFan,
      team,
    });
    fanRepository.findOne.mockResolvedValue(activeFan);
    teamRepository.findOne.mockResolvedValue(team);
    fanTeamRepository.findOne.mockResolvedValue(association);
    fanTeamRepository.remove.mockResolvedValue(association);

    await expect(service.remove(17, 3)).resolves.toEqual({
      message: 'Team association removed successfully',
    });
    expect(fanTeamRepository.remove).toHaveBeenCalledWith(association);
  });

  it('reports a missing association on remove', async () => {
    fanRepository.findOne.mockResolvedValue(activeFan);
    teamRepository.findOne.mockResolvedValue(team);
    fanTeamRepository.findOne.mockResolvedValue(null);

    await expect(service.remove(17, 3)).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
  });
});
