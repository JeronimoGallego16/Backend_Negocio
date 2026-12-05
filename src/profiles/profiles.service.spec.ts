import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { ExecutionContext } from '@nestjs/common';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import { FansService } from '../fans/fans.service';
import { PlayersService } from '../players/players.service';
import { ProfileType } from './dto/create-profile.dto';
import { ProfilesService } from './profiles.service';

describe('ProfilesService', () => {
  const fans = { create: jest.fn() };
  const players = { createOwn: jest.fn() };
  const service = new ProfilesService(
    fans as unknown as FansService,
    players as unknown as PlayersService,
  );

  beforeEach(() => jest.resetAllMocks());

  it('creates only a fan profile for FAN', async () => {
    await service.createForUser({ userId: 4, profileType: ProfileType.FAN });

    expect(fans.create).toHaveBeenCalledWith(4);
    expect(players.createOwn).not.toHaveBeenCalled();
  });

  it('creates only a player profile for PLAYER and requires player data', async () => {
    const player = { name: 'Ana' };
    await service.createForUser({
      userId: 4,
      profileType: ProfileType.PLAYER,
      player,
    });

    expect(players.createOwn).toHaveBeenCalledWith(4, player);
    expect(fans.create).not.toHaveBeenCalled();
    await expect(
      service.createForUser({ userId: 4, profileType: ProfileType.PLAYER }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
  });
});

describe('ServiceTokenGuard', () => {
  const contextWith = (token?: string) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-service-token': token } }),
      }),
    }) as unknown as ExecutionContext;
  const guard = (secret?: string) =>
    new ServiceTokenGuard(
      new ConfigService({ INTERNAL_SERVICE_TOKEN: secret }),
    );

  it('accepts only the configured token', () => {
    expect(guard('s3cret').canActivate(contextWith('s3cret'))).toBe(true);
    expect(() => guard('s3cret').canActivate(contextWith('other'))).toThrow();
    expect(() => guard('s3cret').canActivate(contextWith())).toThrow();
  });

  it('fails closed when no token is configured', () => {
    expect(() => guard().canActivate(contextWith('anything'))).toThrow();
  });
});
