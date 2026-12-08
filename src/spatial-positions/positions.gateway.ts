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
import { MatchStateEvents } from '../matches/match-state-events';
import { SpatialPosition } from './entities/spatial-position.entity';
import type { TrackingService } from './tracking.service';

class InactiveMatchError extends Error {}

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
    private readonly stateEvents: MatchStateEvents,
  ) {}

  afterInit(server: Namespace): void {
    this.stateEvents.on('changed', (matchId: number, state: string) => {
      if (state.trim().toUpperCase() !== 'ACTIVE') this.endTracking(matchId, state);
    });
    server.use((socket, next) => {
      void this.authorize(socket)
        .then(() => next())
        .catch((error: unknown) => {
          this.logger.warn(
            `Socket position subscription rejected: ${error instanceof Error ? error.message : 'unknown'} (matchId=${JSON.stringify(socket.handshake.query.matchId)}, origin=${socket.handshake.headers.origin ?? 'none'}, transport=${socket.conn.transport.name})`,
          );
          next(error instanceof InactiveMatchError
            ? error
            : new Error('Unauthorized position subscription'));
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
    const match = await this.matches.findOne(matchId);
    if (match.state.trim().toUpperCase() !== 'ACTIVE') {
      throw new InactiveMatchError('El partido no está activo.');
    }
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
    const matchId = socket.data.matchId as number;
    await socket.join(`match:${matchId}`);
    try {
      const match = await this.matches.findOne(matchId);
      if (match.state.trim().toUpperCase() !== 'ACTIVE') {
        socket.emit('tracking.ended', { matchId, state: match.state });
        await socket.leave(`match:${matchId}`);
        return;
      }
      socket.emit('subscribed', { matchId });
    } catch (error: unknown) {
      this.logger.error(`Unable to verify match ${matchId} after joining`, error);
      socket.disconnect(true);
    }
  }

  async watchedActiveMatchIds(): Promise<number[]> {
    const ids = [...this.server.adapter.rooms.keys()]
      .filter((room) => /^match:[1-9]\d*$/.test(room))
      .map((room) => Number(room.slice(6)));
    const results = await Promise.all(ids.map(async (id) => {
      const match = await this.matches.findOne(id);
      if (match.state.trim().toUpperCase() !== 'ACTIVE') {
        this.endTracking(id, match.state);
        return null;
      }
      return id;
    }));
    return results.filter((id): id is number => id !== null);
  }

  private endTracking(matchId: number, state: string): void {
    const room = `match:${matchId}`;
    this.server.to(room).emit('tracking.ended', { matchId, state });
    this.server.in(room).socketsLeave(room);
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
