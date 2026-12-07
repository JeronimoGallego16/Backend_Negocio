import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import axios from 'axios';
import { Request } from 'express';
import { SERVICE_ROUTE } from './service-token.guard';
import { EPAYCO_WEBHOOK_ROUTE } from './epayco-webhook.decorator';

interface PermissionValidationResponse {
  allowed: boolean;
  userId?: unknown;
}

export interface AuthenticatedRequest extends Request {
  authenticatedUserId: number;
}

type SecurityRequest = Pick<Request, 'headers' | 'method' | 'path'>;

@Injectable()
export class SecurityGuard implements CanActivate {
  private readonly logger = new Logger(SecurityGuard.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly reflector?: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() === 'ws') {
      return true;
    }

    const isServiceRoute = this.reflector?.getAllAndOverride<boolean>(
      SERVICE_ROUTE,
      [context.getHandler(), context.getClass()],
    );
    const isEpaycoWebhook = this.reflector?.getAllAndOverride<boolean>(
      EPAYCO_WEBHOOK_ROUTE,
      [context.getHandler(), context.getClass()],
    );
    if (isServiceRoute || isEpaycoWebhook) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.authenticatedUserId = await this.validate(request);
    return true;
  }

  async validate(request: SecurityRequest): Promise<number> {
    const authenticationHeaders =
      this.getSecurityAuthenticationHeaders(request);

    const securityBaseUrl = this.configService.get<string>('MS_SECURITY');
    if (!securityBaseUrl) {
      this.logger.error('MS_SECURITY no esta configurada');
      throw new ServiceUnavailableException(
        'Servicio de seguridad no configurado',
      );
    }

    try {
      const response = await axios.post<PermissionValidationResponse>(
        `${securityBaseUrl}/api/internal/security/permissions-validation`,
        {
          url: request.path,
          method: request.method,
        },
        {
          headers: authenticationHeaders,
          timeout: 5000,
        },
      );

      if (response.data.allowed === true) {
        const userId = response.data.userId;
        if (
          typeof userId !== 'number' ||
          !Number.isSafeInteger(userId) ||
          userId <= 0
        ) {
          this.logger.error(
            'El servicio de seguridad no devolvio una identidad valida',
          );
          throw new ServiceUnavailableException(
            'Identidad autenticada no disponible',
          );
        }
        return userId;
      }

      throw new ForbiddenException(
        'No tiene permiso para acceder a este recurso',
      );
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }

      if (axios.isAxiosError(error)) {
        const status = error.response?.status;
        this.logger.warn(
          `Validacion de permisos rechazada: ${status ?? error.code ?? 'sin respuesta'}`,
        );

        if (status === 401) {
          throw new UnauthorizedException('Token invalido o expirado');
        }
        if (status === 403) {
          throw new ForbiddenException(
            'No tiene permiso para acceder a este recurso',
          );
        }
      }

      this.logger.error('No fue posible consultar el servicio de seguridad');
      throw new ServiceUnavailableException(
        'Servicio de seguridad no disponible',
      );
    }
  }

  /**
   * Builds authentication headers for the security service from the incoming request.
   *
   * @param request - Incoming request containing a bearer token or auth cookie.
   * @returns Headers that allow the security service to resolve the JWT.
   */
  private getSecurityAuthenticationHeaders(
    request: SecurityRequest,
  ): { Authorization: string } | { Cookie: string } {
    const authorization = request.headers.authorization;
    if (authorization) {
      return {
        Authorization: `Bearer ${this.extractBearerToken(authorization)}`,
      };
    }

    const cookieHeader = request.headers.cookie;
    const cookieName =
      this.configService.get<string>('SECURITY_JWT_COOKIE_NAME') ||
      'AUTH_TOKEN';
    const authCookie = cookieHeader
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${cookieName}=`));

    if (authCookie && authCookie.slice(cookieName.length + 1).trim()) {
      return { Cookie: authCookie };
    }

    throw new UnauthorizedException('Token de autorizacion faltante');
  }

  /**
   * Extracts a JWT from a bearer authorization header.
   *
   * @param authorization - Value of the incoming Authorization header.
   * @returns The bearer JWT.
   */
  private extractBearerToken(authorization?: string): string {
    if (!authorization) {
      throw new UnauthorizedException('Token de autorizacion faltante');
    }

    const [scheme, token] = authorization.split(' ');
    if (
      scheme !== 'Bearer' ||
      !token ||
      authorization.split(' ').length !== 2
    ) {
      throw new UnauthorizedException('Formato de Authorization invalido');
    }

    return token;
  }
}
