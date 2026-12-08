import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { EpaycoCheckoutService } from './epayco-checkout.service';
import { Purchase, PurchaseStatus } from './entities/purchase.entity';
import { PaymentTransactionStatus } from './entities/payment-transaction.entity';
import { PurchasesService } from './purchases.service';

describe('EpaycoCheckoutService', () => {
  const reference = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
  const purchase = {
    reference, currency: 'COP', totalAmount: '12500.25',
    status: PurchaseStatus.PENDING_PAYMENT, expiresAt: new Date(Date.now() + 600000),
  } as Purchase;
  const findOwn = jest.fn<PurchasesService['findOwn']>();
  const config = new ConfigService({
    EPAYCO_PUBLIC_KEY: 'public-test', EPAYCO_PRIVATE_KEY: 'private-test',
    EPAYCO_SANDBOX_ONLY: 'true', EPAYCO_CONFIRMATION_URL: 'https://example.test/api/payments/epayco/confirmation',
  });
  const purchases = Object.assign(Object.create(PurchasesService.prototype) as PurchasesService, { findOwn });
  const service = new EpaycoCheckoutService(config, purchases);

  beforeEach(() => findOwn.mockResolvedValue(purchase));
  afterEach(() => { jest.restoreAllMocks(); findOwn.mockReset(); });

  it('creates a test session using only the stored purchase amount and reference', async () => {
    const post = jest.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { token: 'provider-token' } })
      .mockResolvedValueOnce({ data: { success: true, data: { sessionId: 'session-123' } } });
    await expect(service.create(17, reference)).resolves.toEqual({ sessionId: 'session-123', test: true });
    expect(findOwn).toHaveBeenCalledWith(17, reference);
    expect(post).toHaveBeenNthCalledWith(2, 'https://apify.epayco.co/payment/session/create',
      expect.objectContaining({ amount: 12500.25, invoice: reference, currency: 'COP', method: 'POST' }),
      expect.objectContaining({ timeout: 5000, maxRedirects: 0 }));
  });

  it('refuses missing configuration, expired reservations and provider errors', async () => {
    const post = jest.spyOn(axios, 'post');
    const unconfigured = new EpaycoCheckoutService(new ConfigService({}), purchases);
    await expect(unconfigured.create(17, reference)).rejects.toMatchObject({ status: 503 });
    expect(post).not.toHaveBeenCalled();
    findOwn.mockResolvedValueOnce({ ...purchase, expiresAt: new Date(0) });
    await expect(service.create(17, reference)).rejects.toMatchObject({ status: 409 });
    expect(post).not.toHaveBeenCalled();
    post.mockRejectedValueOnce(new Error('offline'));
    await expect(service.create(17, reference)).rejects.toMatchObject({ status: 503 });
  });

  it.each(['4999.99', '200000.01', 'NaN', 'Infinity'])(
    'explains and rejects unsupported ePayco totals before calling the provider (%s)',
    async (totalAmount) => {
      findOwn.mockResolvedValueOnce({ ...purchase, totalAmount });
      const post = jest.spyOn(axios, 'post');

      await expect(service.create(17, reference)).rejects.toMatchObject({
        status: 409,
        message:
          'El monto total de la compra debe estar entre COP 5.000 y COP 200.000 para pagar con ePayco.',
      });

      expect(post).not.toHaveBeenCalled();
    },
  );

  it.each(['5000', '200000'])(
    'accepts the ePayco total boundary %s',
    async (totalAmount) => {
      const post = jest.spyOn(axios, 'post')
        .mockResolvedValueOnce({ data: { token: 'provider-token' } })
        .mockResolvedValueOnce({ data: { success: true, data: { sessionId: 'session-123' } } });
      findOwn.mockResolvedValueOnce({ ...purchase, totalAmount });

      await expect(service.create(17, reference)).resolves.toEqual({
        sessionId: 'session-123',
        test: true,
      });
      expect(post).toHaveBeenNthCalledWith(2,
        'https://apify.epayco.co/payment/session/create',
        expect.objectContaining({ amount: Number(totalAmount) }),
        expect.any(Object));
    },
  );

  it('does not return a session if the purchase changed during provider requests', async () => {
    jest.spyOn(axios, 'post')
      .mockResolvedValueOnce({ data: { token: 'provider-token' } })
      .mockResolvedValueOnce({ data: { success: true, data: { sessionId: 'session-123' } } });
    findOwn.mockResolvedValueOnce(purchase).mockResolvedValueOnce({ ...purchase, status: PurchaseStatus.PAID });
    await expect(service.create(17, reference)).rejects.toMatchObject({ status: 409 });
  });

  it('does not start another checkout while a provider transaction is pending', async () => {
    findOwn.mockResolvedValueOnce({ ...purchase, paymentAttempts: [
      { status: PaymentTransactionStatus.OBSERVED, providerResponseCode: 3 },
    ] });
    const post = jest.spyOn(axios, 'post');
    await expect(service.create(17, reference)).rejects.toMatchObject({ status: 409 });
    expect(post).not.toHaveBeenCalled();
  });
});
