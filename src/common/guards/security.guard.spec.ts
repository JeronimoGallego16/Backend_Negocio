import { jest } from '@jest/globals';
import {
  ExecutionContext,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import axios from 'axios';
import { SecurityGuard } from './security.guard';

describe('SecurityGuard authenticated identity', () => {
  const guard = new SecurityGuard(
    new ConfigService({ MS_SECURITY: 'http://security' }),
  );
  const request = () => ({
    path: '/api/fans',
    method: 'POST',
    headers: { authorization: 'Bearer valid-token' },
    authenticatedUserId: undefined as number | undefined,
  });

  afterEach(() => jest.restoreAllMocks());

  it('uses the user identity returned by the security service', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    const req = request();

    await expect(
      guard.canActivate(new ExecutionContextHost([req])),
    ).resolves.toBe(true);
    expect(req.authenticatedUserId).toBe(17);
  });

  it('fails closed when the security service does not return a valid identity', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true } });
    const req = request();

    await expect(
      guard.canActivate(new ExecutionContextHost([req])),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(req.authenticatedUserId).toBeUndefined();
  });

  it('does not attach an identity when access is denied', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: false, userId: 17 } });
    const req = request();

    await expect(
      guard.canActivate(new ExecutionContextHost([req])),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(req.authenticatedUserId).toBeUndefined();
  });

  it('leaves WebSocket authentication to the gateway middleware', async () => {
    const validate = jest.spyOn(guard, 'validate');
    const context = {
      getType: () => 'ws',
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(validate).not.toHaveBeenCalled();
  });
});
