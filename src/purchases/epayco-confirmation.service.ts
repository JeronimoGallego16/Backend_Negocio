import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHash, timingSafeEqual } from 'node:crypto';

export interface VerifiedEpaycoConfirmation {
  reference: string;
  transactionId: string;
  invoice: string;
  amount: string;
  currency: 'COP';
  responseCode: number;
}

@Injectable()
export class EpaycoConfirmationService {
  private readonly logger = new Logger(EpaycoConfirmationService.name);

  constructor(private readonly config: ConfigService) {}

  async verify(input: unknown): Promise<VerifiedEpaycoConfirmation> {
    const customerId = this.config.get<string>('EPAYCO_CUSTOMER_ID')?.trim();
    const pKey = this.config.get<string>('EPAYCO_P_KEY')?.trim();
    if (!customerId || !pKey) {
      this.logger.error('ePayco confirmation credentials are not configured');
      throw new ServiceUnavailableException('ePayco no está configurado');
    }

    const data = this.record(input);
    const reference = this.text(data.x_ref_payco);
    const transactionId = this.text(data.x_transaction_id);
    const amount = this.text(data.x_amount);
    const currency = this.text(data.x_currency_code);
    const signature = this.text(data.x_signature);
    if (
      !/^[a-zA-Z0-9_-]{1,100}$/.test(reference) ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(transactionId) ||
      !/^[0-9]+(?:\.[0-9]{1,2})?$/.test(amount) ||
      currency !== 'COP' ||
      !/^[a-fA-F0-9]{64}$/.test(signature)
    ) {
      throw new BadRequestException('Confirmación de ePayco inválida');
    }
    const expected = createHash('sha256')
      .update(`${customerId}^${pKey}^${reference}^${transactionId}^${amount}^${currency}`)
      .digest();
    const received = Buffer.from(signature, 'hex');
    if (!timingSafeEqual(expected, received)) {
      throw new BadRequestException('Firma de ePayco inválida');
    }

    let response: unknown;
    try {
      const result = await axios.get<unknown>(
        `https://secure.epayco.co/validation/v1/reference/${reference}`,
        { timeout: 5000, maxRedirects: 0 },
      );
      response = result.data;
    } catch {
      this.logger.error('No fue posible verificar la transacción con ePayco');
      throw new ServiceUnavailableException('No fue posible verificar el pago');
    }
    const envelope = this.record(response);
    if (
      (envelope.success !== true && envelope.status !== true) ||
      envelope.success === false || envelope.status === false
    ) {
      this.logger.log(
        'Consultando la transacción de ePayco mediante la API autenticada',
      );
      return this.verifyApiflow(reference, transactionId, amount, currency);
    }
    const verified = this.record(envelope.data);
    const invoice = this.text(verified.x_id_invoice);
    const verifiedAmount = this.text(verified.x_amount);
    const responseCode = this.text(verified.x_cod_response);
    const testRequest = this.text(verified.x_test_request).toLowerCase();
    if (
      this.text(verified.x_cust_id_cliente) !== customerId ||
      this.text(verified.x_ref_payco) !== reference ||
      this.text(verified.x_transaction_id) !== transactionId ||
      this.text(verified.x_currency_code) !== currency ||
      !/^[0-9]+(?:\.[0-9]{1,2})?$/.test(verifiedAmount) ||
      this.cents(verifiedAmount) !== this.cents(amount) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invoice) ||
      !/^(?:1|2|3|4|6|7|8|9|10|11)$/.test(responseCode) ||
      testRequest !== 'true'
    ) {
      throw new BadRequestException('Los datos verificados de ePayco no coinciden');
    }
    return {
      reference,
      transactionId,
      invoice,
      amount: verifiedAmount,
      currency: 'COP',
      responseCode: Number(responseCode),
    };
  }

  private async verifyApiflow(
    reference: string,
    transactionId: string,
    amount: string,
    currency: string,
  ): Promise<VerifiedEpaycoConfirmation> {
    const publicKey = this.config.get<string>('EPAYCO_PUBLIC_KEY')?.trim();
    const privateKey = this.config.get<string>('EPAYCO_PRIVATE_KEY')?.trim();
    if (!publicKey || !privateKey) {
      this.logger.error('Credenciales para consulta autenticada de ePayco no configuradas');
      throw new ServiceUnavailableException('ePayco no confirmó la transacción');
    }

    let response: unknown;
    try {
      const login = await axios.post<unknown>('https://apify.epayco.co/login', {}, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${publicKey}:${privateKey}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        timeout: 5000,
        maxRedirects: 0,
      });
      const token = this.record(login.data).token;
      if (typeof token !== 'string' || !token) throw new Error('Invalid provider token');
      const result = await axios.get<unknown>(
        `https://apiflow.epayco.co/payment/api/v1/transactions/${reference}`,
        {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          timeout: 5000,
          maxRedirects: 0,
        },
      );
      response = result.data;
    } catch {
      this.logger.error('No fue posible consultar la API autenticada de ePayco');
      throw new ServiceUnavailableException('No fue posible verificar el pago');
    }

    const envelope = this.record(response);
    if (envelope.success !== true) {
      this.logger.warn('La API autenticada de ePayco no confirmó la transacción');
      throw new ServiceUnavailableException('ePayco no confirmó la transacción');
    }
    const verified = this.record(envelope.data);
    const states: Record<string, number> = {
      Aceptada: 1, Rechazada: 2, Pendiente: 3, Fallida: 4,
    };
    const state = this.text(verified.status);
    const responseCode = Object.hasOwn(states, state) ? states[state] : undefined;
    const invoice = this.text(verified.invoice);
    const verifiedAmount = this.text(verified.amount);
    const testMode = this.text(verified.testMode).toLowerCase();
    if (
      this.text(verified.refPayco) !== reference ||
      this.text(verified.receipt) !== transactionId ||
      this.text(verified.currency) !== currency ||
      !/^[0-9]+(?:\.[0-9]{1,2})?$/.test(verifiedAmount) ||
      this.cents(verifiedAmount) !== this.cents(amount) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invoice) ||
      responseCode === undefined ||
      !['true', '1', 'yes'].includes(testMode)
    ) {
      throw new BadRequestException('Los datos verificados de ePayco no coinciden');
    }
    return {
      reference,
      transactionId,
      invoice,
      amount: verifiedAmount,
      currency: 'COP',
      responseCode,
    };
  }

  private record(value: unknown): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new BadRequestException('Respuesta de ePayco inválida');
    }
    return value as Record<string, unknown>;
  }

  private text(value: unknown): string {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'boolean') return String(value);
    return '';
  }

  private cents(value: string): bigint {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  }
}
