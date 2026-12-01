import { jest } from '@jest/globals';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import request from 'supertest';
import { App } from 'supertest/types';
import { BallsController } from '../src/balls/balls.controller';
import { BallsService } from '../src/balls/balls.service';
import { Ball } from '../src/balls/entities/ball.entity';
import { SecurityGuard } from '../src/common/guards/security.guard';

describe('Ball routes', () => {
  let app: INestApplication<App>;
  const ball = Object.assign(new Ball(), {
    ballId: 5,
    matchId: 7,
    isActive: true,
    createdAt: new Date(),
  });
  const balls = {
    create: jest.fn<BallsService['create']>(),
    findByMatch: jest.fn<BallsService['findByMatch']>(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [BallsController],
      providers: [
        { provide: BallsService, useValue: balls },
        {
          provide: ConfigService,
          useValue: new ConfigService({ MS_SECURITY: 'http://security' }),
        },
        SecurityGuard,
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalGuards(module.get(SecurityGuard));
    await app.init();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  afterAll(async () => app.close());

  it('creates and reads a match ball when authorized', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    balls.create.mockResolvedValue(ball);
    balls.findByMatch.mockResolvedValue(ball);
    await request(app.getHttpServer())
      .post('/api/matches/7/ball')
      .set('Authorization', 'Bearer valid')
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/matches/7/ball')
      .set('Authorization', 'Bearer valid')
      .expect(200);
    expect(balls.create).toHaveBeenCalledWith(7);
    expect(balls.findByMatch).toHaveBeenCalledWith(7);
  });

  it('rejects denied and unauthenticated requests', async () => {
    await request(app.getHttpServer()).get('/api/matches/7/ball').expect(401);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: false } });
    await request(app.getHttpServer())
      .post('/api/matches/7/ball')
      .set('Authorization', 'Bearer valid')
      .expect(403);
    expect(balls.create).not.toHaveBeenCalled();
  });
});
