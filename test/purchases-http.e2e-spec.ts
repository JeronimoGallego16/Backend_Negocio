import { jest } from '@jest/globals';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import axios from 'axios';
import request from 'supertest';
import { App } from 'supertest/types';
import { SecurityGuard } from '../src/common/guards/security.guard';
import { PurchasesController } from '../src/purchases/purchases.controller';
import { PurchasesService } from '../src/purchases/purchases.service';
import { EpaycoCheckoutService } from '../src/purchases/epayco-checkout.service';
import { EpaycoWebhookController } from '../src/purchases/epayco-webhook.controller';
import { PaymentSettlementService } from '../src/purchases/payment-settlement.service';
import { EpaycoConfirmationService } from '../src/purchases/epayco-confirmation.service';
import { createHash } from 'node:crypto';

describe('Reservation endpoint', () => {
  let app: INestApplication<App>;
  const reserve = jest.fn<PurchasesService['reserve']>();
  const findOwn = jest.fn<PurchasesService['findOwn']>();
  const findMine = jest.fn<PurchasesService['findMine']>();
  const create = jest.fn<EpaycoCheckoutService['create']>();
  const settle = jest.fn<PaymentSettlementService['settle']>();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PurchasesController, EpaycoWebhookController],
      providers: [
        { provide: PurchasesService, useValue: { reserve, findOwn, findMine } },
        { provide: EpaycoCheckoutService, useValue: { create } },
        { provide: PaymentSettlementService, useValue: { settle } },
        EpaycoConfirmationService,
        { provide: ConfigService, useValue: new ConfigService({ MS_SECURITY: 'http://security', EPAYCO_CUSTOMER_ID: '123', EPAYCO_P_KEY: 'test-key' }) },
        SecurityGuard,
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalGuards(module.get(SecurityGuard));
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
    settle.mockImplementation(async (body) => {
      await module.get(EpaycoConfirmationService).verify(body);
      return 'ISSUED' as Awaited<ReturnType<PaymentSettlementService['settle']>>;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    reserve.mockReset();
    findOwn.mockReset();
    findMine.mockReset();
    create.mockReset();
  });
  afterAll(async () => app.close());

  it('uses the verified user and rejects untrusted prices and invalid quantities', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    reserve.mockResolvedValue({ purchaseId: 1 } as Awaited<ReturnType<PurchasesService['reserve']>>);
    await request(app.getHttpServer()).post('/api/purchases/reservations')
      .set('Authorization', 'Bearer valid')
      .send({ matchId: 1, localityId: 2, quantity: 3 }).expect(201);
    expect(reserve).toHaveBeenCalledWith(17, { matchId: 1, localityId: 2, quantity: 3 });
    await request(app.getHttpServer()).post('/api/purchases/reservations')
      .set('Authorization', 'Bearer valid')
      .send({ matchId: 1, localityId: 2, quantity: 1, totalAmount: '0.01' }).expect(400);
    await request(app.getHttpServer()).post('/api/purchases/reservations')
      .set('Authorization', 'Bearer valid')
      .send({ matchId: 1, localityId: 2, quantity: 4 }).expect(400);
    expect(reserve).toHaveBeenCalledTimes(1);
  });

  it('rejects unauthenticated reservations', async () => {
    await request(app.getHttpServer()).post('/api/purchases/reservations')
      .send({ matchId: 1, localityId: 2, quantity: 1 }).expect(401);
    expect(reserve).not.toHaveBeenCalled();
  });

  it('uses the verified identity when reading a purchase', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    const reference = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
    findOwn.mockResolvedValue({ reference } as Awaited<ReturnType<PurchasesService['findOwn']>>);
    await request(app.getHttpServer()).get(`/api/purchases/${reference}`)
      .set('Authorization', 'Bearer valid').expect(200);
    expect(findOwn).toHaveBeenCalledWith(17, reference);
    await request(app.getHttpServer()).get('/api/purchases/invalid')
      .set('Authorization', 'Bearer valid').expect(400);
    expect(findOwn).toHaveBeenCalledTimes(1);
  });

  it('requires authentication and scopes purchase history to the verified user', async () => {
    await request(app.getHttpServer()).get('/api/purchases').expect(401);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    findMine.mockResolvedValue([]);
    await request(app.getHttpServer()).get('/api/purchases')
      .set('Authorization', 'Bearer valid').expect(200).expect([]);
    expect(findMine).toHaveBeenCalledWith(17);
  });

  it('protects checkout and forwards the authenticated owner', async () => {
    const reference = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
    await request(app.getHttpServer()).post(`/api/purchases/${reference}/checkout`).expect(401);
    jest.spyOn(axios, 'post').mockResolvedValue({ data: { allowed: true, userId: 17 } });
    create.mockResolvedValue({ sessionId: 'session-123', test: true });
    await request(app.getHttpServer()).post(`/api/purchases/${reference}/checkout`)
      .set('Authorization', 'Bearer valid').expect(201).expect({ sessionId: 'session-123', test: true });
    expect(create).toHaveBeenCalledWith(17, reference);
  });

  it('accepts form webhook only after signature and provider verification', async () => {
    const reference = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
    const body = {
      x_ref_payco: '12345', x_transaction_id: 'transaction-1', x_amount: '12500.25',
      x_currency_code: 'COP', x_signature: createHash('sha256')
        .update('123^test-key^12345^transaction-1^12500.25^COP').digest('hex'),
    };
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: {
      success: true, data: { ...body, x_cust_id_cliente: '123', x_id_invoice: reference,
        x_cod_response: '1', x_test_request: 'true' },
    } });
    await request(app.getHttpServer()).post('/api/payments/epayco/confirmation')
      .type('form').send({ ...body, x_signature: '0'.repeat(64) }).expect(400);
    expect(get).not.toHaveBeenCalled();
    await request(app.getHttpServer()).post('/api/payments/epayco/confirmation')
      .type('form').send(body).expect(200);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
