import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationError } from '../common/errors/application-error';
import { Scenario, ScenarioStatus } from '../scenarios/entities/scenario.entity';
import { Tournament } from '../tournaments/entities/tournament.entity';
import {
  TournamentScenario,
  TournamentScenarioStatus,
} from './entities/tournament-scenario.entity';
import { TournamentScenarioMapper } from './mappers/tournament-scenario.mapper';
import { TournamentScenariosService } from './tournament-scenarios.service';

describe('TournamentScenariosService', () => {
  const assignmentRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };
  const tournamentRepository = {
    findOne: jest.fn(),
  };
  const scenarioRepository = {
    findOne: jest.fn(),
  };
  const service = new TournamentScenariosService(
    assignmentRepository as unknown as Repository<TournamentScenario>,
    tournamentRepository as unknown as Repository<Tournament>,
    scenarioRepository as unknown as Repository<Scenario>,
    new TournamentScenarioMapper(),
  );
  const tournament = Object.assign(new Tournament(), { tournamentId: 3 });
  const scenario = Object.assign(new Scenario(), {
    scenarioId: 8,
    status: ScenarioStatus.ACTIVE,
  });
  const assignment = Object.assign(new TournamentScenario(), {
    tournamentScenarioId: 12,
    tournament,
    scenario,
    status: TournamentScenarioStatus.ASSIGNED,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    tournamentRepository.findOne.mockResolvedValue(tournament);
    scenarioRepository.findOne.mockResolvedValue(scenario);
  });

  it('rejects assigning a scenario already assigned to the tournament', async () => {
    assignmentRepository.findOne.mockResolvedValue(
      Object.assign(new TournamentScenario(), {
        tournamentScenarioId: 12,
        tournament,
        scenario,
        status: TournamentScenarioStatus.ASSIGNED,
      }),
    );

    await expect(
      service.assign({ tournamentId: 3, scenarioId: 8 }),
    ).rejects.toBeInstanceOf(ApplicationError);
    expect(assignmentRepository.save).not.toHaveBeenCalled();
  });

  it('reactivates a withdrawn assignment instead of creating a duplicate', async () => {
    const assignment = Object.assign(new TournamentScenario(), {
      tournamentScenarioId: 12,
      tournament,
      scenario,
      status: TournamentScenarioStatus.WITHDRAWN,
      assignedAt: new Date('2026-01-01T00:00:00.000Z'),
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    assignmentRepository.findOne.mockResolvedValue(assignment);
    assignmentRepository.save.mockImplementation(
      async (entity: TournamentScenario) => entity,
    );

    const result = await service.assign({ tournamentId: 3, scenarioId: 8 });

    expect(result.status).toBe(TournamentScenarioStatus.ASSIGNED);
    expect(assignmentRepository.save).toHaveBeenCalledTimes(1);
    expect(assignmentRepository.save.mock.calls[0][0].assignedAt.getTime()).toBeGreaterThan(
      new Date('2026-01-01T00:00:00.000Z').getTime(),
    );
  });

  it('does not assign inactive scenarios', async () => {
    scenarioRepository.findOne.mockResolvedValue({
      ...scenario,
      status: ScenarioStatus.INACTIVE,
    });

    await expect(
      service.assign({ tournamentId: 3, scenarioId: 8 }),
    ).rejects.toBeInstanceOf(ApplicationError);
    expect(assignmentRepository.findOne).not.toHaveBeenCalled();
  });

  it('requires an assignment to be withdrawn before permanent deletion', async () => {
    assignmentRepository.findOne.mockResolvedValue(assignment);

    await expect(service.remove(12)).rejects.toBeInstanceOf(ApplicationError);
    expect(assignmentRepository.remove).not.toHaveBeenCalled();
  });
});
