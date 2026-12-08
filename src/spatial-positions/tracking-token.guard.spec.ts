import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TrackingTokenGuard } from './tracking-token.guard';

describe('TrackingTokenGuard', () => {
  const context = (token?: string) => ({
    switchToHttp: () => ({ getRequest: () => ({ headers: { 'x-service-token': token } }) }),
  }) as ExecutionContext;

  it('fails closed if the tracking secret is missing or reused', () => {
    expect(() => new TrackingTokenGuard(new ConfigService({})).canActivate(context())).toThrow();
    const guard = new TrackingTokenGuard(new ConfigService({
      TRACKING_SERVICE_TOKEN: 'same-token',
      INTERNAL_SERVICE_TOKEN: 'same-token',
    }));
    expect(() => guard.canActivate(context('same-token'))).toThrow();
  });
});
