import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHash } from 'node:crypto';
import { EpaycoConfirmationService } from './epayco-confirmation.service';

describe('EpaycoConfirmationService', () => {
  const service = new EpaycoConfirmationService(new ConfigService({
    EPAYCO_CUSTOMER_ID: '123',
    EPAYCO_P_KEY: 'test-key',
  }));
  const invoice = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
  const notification = () => ({
    x_ref_payco: '12345',
    x_transaction_id: 'transaction-1',
    x_amount: '12500.25',
    x_currency_code: 'COP',
    x_signature: createHash('sha256')
      .update('123^test-key^12345^transaction-1^12500.25^COP')
      .digest('hex'),
    x_cod_response: '1',
  });
  const providerData = () => ({
    x_cust_id_cliente: '123',
    x_ref_payco: '12345',
    x_transaction_id: 'transaction-1',
    x_id_invoice: invoice,
    x_amount: '12500.25',
    x_currency_code: 'COP',
    x_cod_response: '2',
    x_test_request: 'true',
  });

  afterEach(() => jest.restoreAllMocks());

  it('uses the verified provider status instead of the unsigned notification status', async () => {
    jest.spyOn(axios, 'get').mockResolvedValue({
      data: { success: true, data: providerData() },
    });

    await expect(service.verify(notification())).resolves.toEqual({
      reference: '12345',
      transactionId: 'transaction-1',
      invoice,
      amount: '12500.25',
      currency: 'COP',
      responseCode: 2,
    });
  });

  it('accepts a successful status envelope but never trusts the notification state', async () => {
    jest.spyOn(axios, 'get').mockResolvedValue({
      data: { status: true, data: providerData() },
    });
    await expect(service.verify(notification())).resolves.toMatchObject({ responseCode: 2 });
  });

  it.each([{ status: false }, { success: false, status: true }, {}])(
    'rejects unsuccessful or ambiguous provider responses: %p',
    async (envelope) => {
      jest.spyOn(axios, 'get').mockResolvedValue({ data: { ...envelope, data: providerData() } });
      await expect(service.verify(notification())).rejects.toMatchObject({ status: 503 });
    },
  );

  it('rejects invalid signatures before querying ePayco', async () => {
    const get = jest.spyOn(axios, 'get');
    await expect(service.verify({ ...notification(), x_amount: '1.00' }))
      .rejects.toMatchObject({ status: 400 });
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    { x_amount: '1.00' },
    { x_id_invoice: 'not-an-order-reference' },
    { x_cust_id_cliente: '999' },
    { x_test_request: 'false' },
    { x_transaction_id: 'other' },
  ])('rejects mismatched or non-sandbox data: %p', async (changes) => {
    jest.spyOn(axios, 'get').mockResolvedValue({
      data: { success: true, data: { ...providerData(), ...changes } },
    });
    await expect(service.verify(notification())).rejects.toMatchObject({ status: 400 });
  });

  it('fails closed when the provider cannot be reached', async () => {
    jest.spyOn(axios, 'get').mockRejectedValue(new Error('offline'));
    await expect(service.verify(notification())).rejects.toMatchObject({ status: 503 });
  });

  it('fails closed when verification credentials are absent', async () => {
    const unconfigured = new EpaycoConfirmationService(new ConfigService({}));
    const get = jest.spyOn(axios, 'get');
    await expect(unconfigured.verify(notification())).rejects.toMatchObject({ status: 503 });
    expect(get).not.toHaveBeenCalled();
  });
});
