import { jest } from '@jest/globals';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import request from 'supertest';
import { App } from 'supertest/types';
import { SecurityGuard } from '../src/common/guards/security.guard';
import { FansController } from '../src/fans/fans.controller';
import { FansService } from '../src/fans/fans.service';

describe('Fan profile routes', () => {
  let app: INestApplication<App>;
  const fan = {
    userId: '17',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const fans = {
    create: jest.fn<FansService['create']>(),
    findOwn: jest.fn<FansService['findOwn']>(),
    setActive: jest.fn<FansService['setActive']>(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FansController],
      providers: [
        { provide: FansService, useValue: fans },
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
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  afterAll(async () => app.close());

  it('uses the verified identity for create, read and update', async () => {
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    fans.create.mockResolvedValue(fan);
    fans.findOwn.mockResolvedValue(fan);
    fans.setActive.mockResolvedValue({ ...fan, isActive: false });

    await request(app.getHttpServer())
      .post('/api/fans/me')
      .set('Authorization', 'Bearer valid')
      .send({ userId: 99 })
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/fans/me')
      .set('Authorization', 'Bearer valid')
      .expect(200);
    await request(app.getHttpServer())
      .patch('/api/fans/me')
      .set('Authorization', 'Bearer valid')
      .send({ isActive: false })
      .expect(200);

    expect(fans.create).toHaveBeenCalledWith(17);
    expect(fans.findOwn).toHaveBeenCalledWith(17);
    expect(fans.setActive).toHaveBeenCalledWith(17, false);
  });

  it('rejects unauthenticated requests and invalid update fields', async () => {
    await request(app.getHttpServer()).get('/api/fans/me').expect(401);
    jest
      .spyOn(axios, 'post')
      .mockResolvedValue({ data: { allowed: true, userId: 17 } });
    await request(app.getHttpServer())
      .patch('/api/fans/me')
      .set('Authorization', 'Bearer valid')
      .send({ isActive: false, userId: 99 })
      .expect(400);
    expect(fans.setActive).not.toHaveBeenCalled();
  });
});
