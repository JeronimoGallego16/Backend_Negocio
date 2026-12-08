import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';

@Injectable()
export class TrackingTokenGuard implements CanActivate {
  private readonly logger = new Logger(TrackingTokenGuard.name);

  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get<string>('TRACKING_SERVICE_TOKEN');
    const internal = this.config.get<string>('INTERNAL_SERVICE_TOKEN');
    if (!expected || expected === internal) {
      this.logger.error('TRACKING_SERVICE_TOKEN falta o coincide con otro token de servicio');
      throw new ServiceUnavailableException('Token de seguimiento no configurado correctamente');
    }
    const received = context.switchToHttp().getRequest<Request>().headers['x-service-token'];
    if (typeof received !== 'string') {
      throw new UnauthorizedException('Token de seguimiento invalido');
    }
    const actualBytes = Buffer.from(received);
    const expectedBytes = Buffer.from(expected);
    if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
      throw new UnauthorizedException('Token de seguimiento invalido');
    }
    return true;
  }
}
