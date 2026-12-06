import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { Fan } from './entities/fan.entity';
import { FansService } from './fans.service';

describe('FansService', () => {
  const repository = {
    findOneBy: jest.fn<Repository<Fan>['findOneBy']>(),
    insert: jest.fn<Repository<Fan>['insert']>(),
    save: jest.fn<(fan: Fan) => Promise<Fan>>(),
  };
  const service = new FansService(repository as unknown as Repository<Fan>);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('creates a fan for the authenticated user without personal data', async () => {
    const fan = Object.assign(new Fan(), { userId: '17', isActive: true });
    repository.findOneBy.mockResolvedValue(fan);

    await expect(service.create(17)).resolves.toEqual(fan);
    expect(repository.insert).toHaveBeenCalledWith({
      userId: '17',
      isActive: true,
    });
    expect(repository.findOneBy).toHaveBeenCalledWith({ userId: '17' });
  });

  it('rejects concurrent duplicate registrations', async () => {
    repository.insert.mockRejectedValue({ code: 'ER_DUP_ENTRY' });

    await expect(service.create(17)).rejects.toMatchObject({
      code: ApplicationErrorCode.CONFLICT,
    });
  });

  it('does not update another account and reports a missing fan', async () => {
    repository.findOneBy.mockResolvedValue(null);

    await expect(service.setActive(17, false)).rejects.toMatchObject({
      code: ApplicationErrorCode.NOT_FOUND,
    });
    expect(repository.findOneBy).toHaveBeenCalledWith({ userId: '17' });
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('updates the active state of the authenticated fan', async () => {
    const fan = Object.assign(new Fan(), { userId: '17', isActive: true });
    repository.findOneBy.mockResolvedValue(fan);
    repository.save.mockImplementation(async (entity) => entity);

    await expect(service.setActive(17, false)).resolves.toMatchObject({
      userId: '17',
      isActive: false,
    });
  });
});
