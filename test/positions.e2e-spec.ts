import { jest } from '@jest/globals';
import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { App } from 'supertest/types';
import { SecurityGuard } from '../src/common/guards/security.guard';
import { MatchResponseDto } from '../src/matches/dto/match-response.dto';
import { MatchesService } from '../src/matches/matches.service';
import { MatchStateEvents } from '../src/matches/match-state-events';
import { SpatialPosition } from '../src/spatial-positions/entities/spatial-position.entity';
import { PositionsGateway } from '../src/spatial-positions/positions.gateway';
import { SpatialPositionsController } from '../src/spatial-positions/spatial-positions.controller';
import { SpatialPositionsService } from '../src/spatial-positions/spatial-positions.service';
import { TrackingService } from '../src/spatial-positions/tracking.service';
import { TrackingTokenGuard } from '../src/spatial-positions/tracking-token.guard';
import { InternalTrackingController } from '../src/spatial-positions/internal-tracking.controller';
import { BallsService } from '../src/balls/balls.service';

describe('Position HTTP and Socket.IO integration', () => {
  let app: INestApplication<App>;
  let port: number;
  const sockets: Socket[] = [];
  const position = Object.assign(new SpatialPosition(), {
    positionId: 1,
    matchId: 7,
    playerId: null,
    ballId: 5,
    x: 10,
    y: 30,
    recordedAt: new Date('2026-01-01T00:00:00Z'),
  });
  const positions = {
    create: jest.fn<SpatialPositionsService['create']>(),
    createBatch: jest.fn<SpatialPositionsService['createBatch']>(),
  };
  const tracking = { snapshot: jest.fn<TrackingService['snapshot']>() };
  const matches = { findOne: jest.fn<MatchesService['findOne']>() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SpatialPositionsController, InternalTrackingController],
      providers: [
        PositionsGateway,
        SecurityGuard,
        TrackingTokenGuard,
        MatchStateEvents,
        {
          provide: ConfigService,
          useValue: new ConfigService({ MS_SECURITY: 'http://security', TRACKING_SERVICE_TOKEN: 'test-tracking-token' }),
        },
        { provide: SpatialPositionsService, useValue: positions },
        { provide: TrackingService, useValue: tracking },
        { provide: MatchesService, useValue: matches },
        { provide: BallsService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalGuards(module.get(SecurityGuard));
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    port = (app.getHttpServer().address() as AddressInfo).port;
  });

  afterEach(() => {
    sockets.splice(0).forEach((socket) => socket.disconnect());
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  afterAll(async () => app.close());

  it('authenticates, joins the match and emits the saved position', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    matches.findOne.mockResolvedValue(
      Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }),
    );
    positions.create.mockResolvedValue(position);
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'],
      reconnection: false,
      query: { matchId: '7' },
      auth: { token: 'valid' },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('subscribed', () => resolve());
      socket.once('connect_error', reject);
    });
    const event = new Promise<SpatialPosition>((resolve) =>
      socket.once('position.updated', resolve),
    );
    await request(app.getHttpServer())
      .post('/api/spatial-positions')
      .set('X-Service-Token', 'test-tracking-token')
      .send({ matchId: 7, ballId: 5, x: 10, y: 30 })
      .expect(201);
    await expect(event).resolves.toMatchObject({
      matchId: 7,
      ballId: 5,
      x: 10,
      y: 30,
    });
    expect(positions.create).toHaveBeenCalledTimes(1);
  });

  it('denies a socket without permission', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: false } });
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'],
      reconnection: false,
      query: { matchId: '7' },
      auth: { token: 'denied' },
    });
    sockets.push(socket);
    await expect(
      new Promise((resolve) => socket.once('connect_error', resolve)),
    ).resolves.toBeInstanceOf(Error);
    expect(socket.connected).toBe(false);
  });

  it('broadcasts a batch and its roster after saving and checking tracking permission', async () => {
    const security = jest.spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }));
    const snapshot = {
      matchId: 7, state: 'ACTIVE', sport: { sportId: 1, name: 'Fútbol' },
      teams: [{ teamId: 1, name: 'Local' }, { teamId: 2, name: 'Visitante' }],
      players: [], ball: { ballId: 5, isActive: true }, positions: [],
    };
    tracking.snapshot.mockResolvedValue(snapshot);
    positions.createBatch.mockResolvedValue([position]);
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'], reconnection: false,
      query: { matchId: '7' }, auth: { token: 'valid' },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('subscribed', () => resolve());
      socket.once('connect_error', reject);
    });
    const roster = new Promise((resolve) => socket.once('tracking.updated', resolve));
    const updated = new Promise((resolve) => socket.once('position.updated', resolve));
    await request(app.getHttpServer())
      .post('/api/spatial-positions/batch')
      .set('X-Service-Token', 'test-tracking-token')
      .send({ positions: [{ matchId: 7, ballId: 5, x: 10, y: 30 }] })
      .expect(201);
    await expect(roster).resolves.toMatchObject({ sport: { name: 'Fútbol' } });
    await expect(updated).resolves.toMatchObject({ matchId: 7, ballId: 5 });
    expect(positions.createBatch).toHaveBeenCalledTimes(1);
    expect(security).toHaveBeenCalledWith(
      expect.any(String),
      { url: '/api/matches/7/tracking', method: 'GET' },
      expect.any(Object),
    );
  });

  it('does not disclose the roster to a socket without tracking permission', async () => {
    jest.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { allowed: true, userId: 17 } })
      .mockResolvedValueOnce({ data: { allowed: true, userId: 17 } })
      .mockResolvedValueOnce({ data: { allowed: false } });
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }));
    tracking.snapshot.mockResolvedValue({
      matchId: 7, state: 'ACTIVE', sport: { sportId: 1, name: 'Fútbol' },
      teams: [{ teamId: 1, name: 'Local' }, { teamId: 2, name: 'Visitante' }],
      players: [], ball: null, positions: [],
    });
    positions.createBatch.mockResolvedValue([position]);
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'], reconnection: false,
      query: { matchId: '7' }, auth: { token: 'valid' },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('subscribed', () => resolve());
      socket.once('connect_error', reject);
    });
    const roster = jest.fn();
    socket.on('tracking.updated', roster);
    const updated = new Promise((resolve) => socket.once('position.updated', resolve));
    await request(app.getHttpServer())
      .post('/api/spatial-positions/batch')
      .set('X-Service-Token', 'test-tracking-token')
      .send({ positions: [{ matchId: 7, ballId: 5, x: 10, y: 30 }] })
      .expect(201);
    await updated;
    expect(roster).not.toHaveBeenCalled();
  });

  it('rejects a browser connection from a different origin', async () => {
    const security = jest.spyOn(axios, 'post');
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'],
      reconnection: false,
      extraHeaders: { Origin: 'https://other.invalid' },
      query: { matchId: '7' },
      auth: { token: 'valid' },
    });
    sockets.push(socket);
    await expect(
      new Promise((resolve) => socket.once('connect_error', resolve)),
    ).resolves.toBeInstanceOf(Error);
    expect(security).not.toHaveBeenCalled();
  });

  it('does not emit if persistence fails', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    const gateway = app.get(PositionsGateway);
    const emit = jest.spyOn(gateway, 'emitPosition');
    positions.create.mockRejectedValue(
      new BadRequestException('Invalid position'),
    );
    await request(app.getHttpServer())
      .post('/api/spatial-positions')
      .set('X-Service-Token', 'test-tracking-token')
      .send({ matchId: 7, ballId: 5, x: 10, y: 30 })
      .expect(400);
    expect(emit).not.toHaveBeenCalled();
  });

  it('disconnects a subscriber whose permission is revoked before delivery', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { allowed: true, userId: 17 } })
      .mockResolvedValueOnce({ data: { allowed: false } });
    matches.findOne.mockResolvedValue(
      Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }),
    );
    positions.create.mockResolvedValue(position);
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'],
      reconnection: false,
      query: { matchId: '7' },
      auth: { token: 'valid' },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('subscribed', () => resolve());
      socket.once('connect_error', reject);
    });
    const received = jest.fn();
    socket.on('position.updated', received);
    const disconnected = new Promise((resolve) =>
      socket.once('disconnect', resolve),
    );
    await request(app.getHttpServer())
      .post('/api/spatial-positions')
      .set('X-Service-Token', 'test-tracking-token')
      .send({ matchId: 7, ballId: 5, x: 10, y: 30 })
      .expect(201);
    await disconnected;
    expect(received).not.toHaveBeenCalled();
  });

  it('requires the tracking secret even for an authenticated user', async () => {
    await request(app.getHttpServer()).get('/api/internal/tracking/matches').expect(401);
    await request(app.getHttpServer()).get('/api/internal/tracking/matches')
      .set('X-Service-Token', 'wrong').expect(401);
    await request(app.getHttpServer()).post('/api/spatial-positions/batch')
      .set('Authorization', 'Bearer valid')
      .send({ positions: [{ matchId: 7, ballId: 5, x: 10, y: 30 }] })
      .expect(401);
  });

  it('counts tabs, removes disconnected sockets and broadcasts match end', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }));
    for (let i = 0; i < 2; i++) {
      const socket = io(`http://127.0.0.1:${port}/positions`, {
        transports: ['websocket'], reconnection: false,
        query: { matchId: '7' }, auth: { token: 'valid' },
      });
      sockets.push(socket);
      await new Promise<void>((resolve, reject) => {
        socket.once('subscribed', () => resolve());
        socket.once('connect_error', reject);
      });
    }
    const watched = () => request(app.getHttpServer()).get('/api/internal/tracking/matches')
      .set('X-Service-Token', 'test-tracking-token').expect(200);
    expect((await watched()).body).toEqual([7]);
    sockets[0].disconnect();
    expect((await watched()).body).toEqual([7]);
    const ended = new Promise((resolve) => sockets[1].once('tracking.ended', resolve));
    app.get(MatchStateEvents).changed(7, 'FINISHED');
    await expect(ended).resolves.toEqual({ matchId: 7, state: 'FINISHED' });
    expect((await watched()).body).toEqual([]);
  });

  it('rejects a subscription when the match is not active', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), { matchId: 7, state: 'FINISHED' }));
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'], reconnection: false,
      query: { matchId: '7' }, auth: { token: 'valid' },
    });
    sockets.push(socket);
    const error = await new Promise<Error>((resolve) => socket.once('connect_error', resolve));
    expect(error.message).toContain('no está activo');
  });

  it('stops listing a match after its last tab disconnects', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    matches.findOne.mockResolvedValue(Object.assign(new MatchResponseDto(), { matchId: 7, state: 'ACTIVE' }));
    const socket = io(`http://127.0.0.1:${port}/positions`, {
      transports: ['websocket'], reconnection: false,
      query: { matchId: '7' }, auth: { token: 'valid' },
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('subscribed', () => resolve());
      socket.once('connect_error', reject);
    });
    socket.disconnect();
    const gateway = app.get(PositionsGateway);
    const deadline = Date.now() + 2000;
    while ((await gateway.watchedActiveMatchIds()).length && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(await gateway.watchedActiveMatchIds()).toEqual([]);
  });
});
