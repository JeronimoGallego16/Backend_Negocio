import { HttpException, Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { SecurityGuard } from '../common/guards/security.guard';
import { MatchesService } from '../matches/matches.service';
import { SpatialPosition } from './entities/spatial-position.entity';
import type { TrackingService } from './tracking.service';

@WebSocketGateway({
  namespace: '/positions',
  cors: {
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200',
    credentials: true,
  },
})
export class PositionsGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  private server!: Namespace;
  private readonly logger = new Logger(PositionsGateway.name);

  constructor(
    private readonly security: SecurityGuard,
    private readonly matches: MatchesService,
  ) {}

  afterInit(server: Namespace): void {
    server.use((socket, next) => {
      void this.authorize(socket)
        .then(() => next())
        .catch(() => {
          this.logger.warn('Socket position subscription rejected');
          next(new Error('Unauthorized position subscription'));
        });
    });
  }

  private async authorize(socket: Socket): Promise<void> {
    const origin = socket.handshake.headers.origin;
    const allowedOrigin =
      process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200';
    if (origin && origin !== allowedOrigin) {
      throw new Error('Socket origin is not allowed');
    }
    const rawMatchId = socket.handshake.query.matchId;
    if (typeof rawMatchId !== 'string' || !/^[1-9]\d*$/.test(rawMatchId)) {
      throw new Error('Invalid match identifier');
    }
    const matchId = Number(rawMatchId);
    if (!Number.isSafeInteger(matchId))
      throw new Error('Invalid match identifier');

    await this.validateCredential(socket.handshake, matchId);
    await this.matches.findOne(matchId);
    socket.data.matchId = matchId;
  }

  private async validateCredential(
    handshake: Socket['handshake'],
    matchId: number,
    resource = 'positions',
  ): Promise<void> {
    const token: unknown = handshake.auth.token;
    if (
      token !== undefined &&
      (typeof token !== 'string' || token.length === 0)
    ) {
      throw new Error('Invalid token');
    }
    await this.security.validate({
      path: `/api/matches/${matchId}/${resource}`,
      method: 'GET',
      headers: {
        ...handshake.headers,
        ...(typeof token === 'string'
          ? { authorization: `Bearer ${token}` }
          : {}),
      },
    });
  }

  async handleConnection(socket: Socket): Promise<void> {
    await socket.join(`match:${socket.data.matchId}`);
    socket.emit('subscribed', { matchId: socket.data.matchId });
  }

  async emitPosition(position: SpatialPosition): Promise<void> {
    await this.emitPositions([position]);
  }

  async emitPositions(
    positions: SpatialPosition[],
    snapshot?: Awaited<ReturnType<TrackingService['snapshot']>>,
  ): Promise<void> {
    const matchId = positions[0].matchId;
    const clients = await this.server
      .in(`match:${matchId}`)
      .fetchSockets();
    await Promise.all(
      clients.map(async (client) => {
        try {
          await this.validateCredential(client.handshake, matchId);
          if (snapshot) {
            try {
              await this.validateCredential(client.handshake, matchId, 'tracking');
              client.emit('tracking.updated', snapshot);
            } catch (error: unknown) {
              if (!(error instanceof HttpException)) throw error;
              this.logger.warn('Socket tracking authorization failed; snapshot withheld');
            }
          }
          for (const position of positions) client.emit('position.updated', position);
        } catch (error: unknown) {
          if (!(error instanceof HttpException)) throw error;
          this.logger.warn(
            'Socket position authorization failed; disconnecting client',
          );
          client.disconnect();
        }
      }),
    );
  }
}
