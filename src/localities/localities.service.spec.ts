import { jest } from '@jest/globals';
import { validate } from 'class-validator';
import { Repository } from 'typeorm';
import { ApplicationError } from '../common/errors/application-error';
import { Scenario } from '../scenarios/entities/scenario.entity';
import {
  Locality,
  LocalityStatus,
  LocalityType,
} from './entities/locality.entity';
import { LocalityMapper } from './mappers/locality.mapper';
import { LocalitiesService } from './localities.service';
import { CreateLocalityDto } from './dto/create-locality.dto';

describe('LocalitiesService', () => {
  const localityRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
  };
  const scenarioRepository = {
    findOne: jest.fn(),
  };
  const service = new LocalitiesService(
    localityRepository as unknown as Repository<Locality>,
    scenarioRepository as unknown as Repository<Scenario>,
    new LocalityMapper(),
  );
  const scenario = Object.assign(new Scenario(), { scenarioId: 4 });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates a locality under an existing scenario and defaults it to active', async () => {
    const locality = Object.assign(new Locality(), {
      localityId: 9,
      scenario,
      name: 'VIP',
      type: LocalityType.VIP,
      description: null,
      capacity: 120,
      status: LocalityStatus.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    scenarioRepository.findOne.mockResolvedValue(scenario);
    localityRepository.findOne.mockImplementation(
      async ({ where }: { where: Record<string, unknown> }) =>
        'name' in where ? null : locality,
    );
    localityRepository.save.mockResolvedValue(locality);

    await expect(
      service.create({
        scenarioId: 4,
        name: ' VIP ',
        type: LocalityType.VIP,
        capacity: 120,
      }),
    ).resolves.toMatchObject({
      localityId: 9,
      scenarioId: 4,
      name: 'VIP',
      status: LocalityStatus.ACTIVE,
    });
    expect(localityRepository.save).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate locality names within one scenario', async () => {
    scenarioRepository.findOne.mockResolvedValue(scenario);
    localityRepository.findOne.mockResolvedValue(new Locality());

    await expect(
      service.create({
        scenarioId: 4,
        name: 'VIP',
        type: LocalityType.VIP,
        capacity: 120,
      }),
    ).rejects.toBeInstanceOf(ApplicationError);
    expect(localityRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an update that duplicates another locality name', async () => {
    const existing = Object.assign(new Locality(), {
      localityId: 9,
      scenario,
      name: 'North',
      type: LocalityType.NORTH,
      capacity: 200,
      status: LocalityStatus.ACTIVE,
    });
    localityRepository.findOne.mockImplementation(
      async ({ where }: { where: Record<string, unknown> }) =>
        'localityId' in where ? existing : new Locality(),
    );

    await expect(service.update(9, { name: 'VIP' })).rejects.toBeInstanceOf(
      ApplicationError,
    );
    expect(localityRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a locality for a scenario that does not exist', async () => {
    scenarioRepository.findOne.mockResolvedValue(null);

    await expect(
      service.create({
        scenarioId: 404,
        name: 'General',
        type: LocalityType.GENERAL,
        capacity: 250,
      }),
    ).rejects.toBeInstanceOf(ApplicationError);
    expect(localityRepository.findOne).not.toHaveBeenCalled();
  });

  it('preserves the configured ticket price as a decimal string', () => {
    const mapper = new LocalityMapper();
    const locality = mapper.toEntity(
      { scenarioId: 4, name: 'VIP', type: LocalityType.VIP, capacity: 120, ticketPrice: '12500.50' },
      scenario,
    );
    expect(mapper.toResponseDto(locality).ticketPrice).toBe('12500.50');
    mapper.mergeEntity(locality, { ticketPrice: null });
    expect(mapper.toResponseDto(locality).ticketPrice).toBeNull();
  });

  it.each(['0', '0.00', '-1', '1.999', '10000000000', '1e3'])(
    'rejects invalid ticket price %s',
    async (ticketPrice) => {
      const dto = Object.assign(new CreateLocalityDto(), {
        scenarioId: 4,
        name: 'VIP',
        type: LocalityType.VIP,
        capacity: 120,
        ticketPrice,
      });
      expect((await validate(dto)).some((error) => error.property === 'ticketPrice')).toBe(true);
    },
  );

  it('accepts a positive price below one unit', async () => {
    const dto = Object.assign(new CreateLocalityDto(), {
      scenarioId: 4,
      name: 'VIP',
      type: LocalityType.VIP,
      capacity: 120,
      ticketPrice: '0.01',
    });
    expect(await validate(dto)).toHaveLength(0);
  });
});
