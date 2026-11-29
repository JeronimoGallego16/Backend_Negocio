import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationError } from '../common/errors/application-error';
import {
  Locality,
  LocalityStatus,
} from '../localities/entities/locality.entity';
import { TournamentScenario } from '../tournament-scenarios/entities/tournament-scenario.entity';
import { Scenario } from './entities/scenario.entity';
import { ScenarioMapper } from './mappers/scenario.mapper';
import { ScenariosService } from './scenarios.service';

describe('ScenariosService', () => {
  const scenarioRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
    count: jest.fn(),
    remove: jest.fn(),
  };
  const tournamentScenarioRepository = {
    count: jest.fn(),
  };
  const localityRepository = {
    count: jest.fn(),
  };
  const service = new ScenariosService(
    scenarioRepository as unknown as Repository<Scenario>,
    tournamentScenarioRepository as unknown as Repository<TournamentScenario>,
    localityRepository as unknown as Repository<Locality>,
    new ScenarioMapper(),
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calculates scenario capacity from active localities only', () => {
    const scenario = Object.assign(new Scenario(), {
      scenarioId: 7,
      name: 'Main arena',
      address: '7 Arena Street',
      city: 'Bogota',
      status: 'ACTIVE',
      parentScenario: null,
      localities: [
        { capacity: 300, status: LocalityStatus.ACTIVE },
        { capacity: 100, status: LocalityStatus.INACTIVE },
      ],
    });

    expect(new ScenarioMapper().toResponseDto(scenario).capacity).toBe(300);
  });

  it('rejects a parent change that would create a hierarchy cycle', async () => {
    const scenario = Object.assign(new Scenario(), {
      scenarioId: 1,
      name: 'Main arena',
      address: '1 Arena Street',
      city: 'Bogota',
      status: 'ACTIVE',
      parentScenario: null,
    });
    const descendant = Object.assign(new Scenario(), {
      scenarioId: 2,
      name: 'Court',
      address: '1 Arena Street',
      city: 'Bogota',
      status: 'ACTIVE',
      parentScenario: scenario,
    });
    scenarioRepository.findOne.mockImplementation(
      ({ where }: { where: { scenarioId: number } }) =>
        Promise.resolve(where.scenarioId === 1 ? scenario : descendant),
    );

    await expect(
      service.update(1, { parentScenarioId: 2 }),
    ).rejects.toBeInstanceOf(ApplicationError);
    expect(scenarioRepository.save).not.toHaveBeenCalled();
  });

  it('prevents permanent deletion while tournament assignments exist', async () => {
    const scenario = Object.assign(new Scenario(), {
      scenarioId: 5,
      name: 'Training hall',
      address: '5 Sport Road',
      city: 'Cali',
      status: 'INACTIVE',
      parentScenario: null,
    });
    scenarioRepository.findOne.mockResolvedValue(scenario);
    scenarioRepository.count.mockResolvedValue(0);
    tournamentScenarioRepository.count.mockResolvedValue(1);
    localityRepository.count.mockResolvedValue(0);

    await expect(service.remove(5)).rejects.toBeInstanceOf(ApplicationError);
    expect(scenarioRepository.remove).not.toHaveBeenCalled();
    expect(tournamentScenarioRepository.count).toHaveBeenCalledWith({
      where: { scenario: { scenarioId: 5 } },
    });
  });

  it('prevents permanent deletion while localities exist', async () => {
    const scenario = Object.assign(new Scenario(), {
      scenarioId: 6,
      name: 'Arena',
      address: '6 Sport Road',
      city: 'Cali',
      status: 'INACTIVE',
      parentScenario: null,
    });
    scenarioRepository.findOne.mockResolvedValue(scenario);
    scenarioRepository.count.mockResolvedValue(0);
    tournamentScenarioRepository.count.mockResolvedValue(0);
    localityRepository.count.mockResolvedValue(1);

    await expect(service.remove(6)).rejects.toBeInstanceOf(ApplicationError);
    expect(scenarioRepository.remove).not.toHaveBeenCalled();
    expect(localityRepository.count).toHaveBeenCalledWith({
      where: { scenario: { scenarioId: 6 } },
    });
  });
});
