import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
  ServiceUnavailableException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';

export const SERVICE_ROUTE = 'serviceRoute';

/** Marks a route as service-to-service: SecurityGuard skips it and ServiceTokenGuard protects it. */
export const ServiceRoute = () => SetMetadata(SERVICE_ROUTE, true);

@Injectable()
export class ServiceTokenGuard implements CanActivate {
  private readonly logger = new Logger(ServiceTokenGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.configService.get<string>('INTERNAL_SERVICE_TOKEN');
    if (!expected) {
      this.logger.error('INTERNAL_SERVICE_TOKEN no esta configurada');
      throw new ServiceUnavailableException('Token de servicio no configurado');
    }

    const request = context.switchToHttp().getRequest<Request>();
    const received = request.headers['x-service-token'];
    if (typeof received !== 'string' || !this.matches(received, expected)) {
      throw new UnauthorizedException('Token de servicio invalido');
    }
    return true;
  }

  private matches(received: string, expected: string): boolean {
    const a = Buffer.from(received);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
