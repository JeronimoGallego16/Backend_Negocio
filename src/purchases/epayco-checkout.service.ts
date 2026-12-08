import { ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { Purchase, PurchaseStatus } from './entities/purchase.entity';
import { PurchasesService } from './purchases.service';

const EPAYCO_MIN_AMOUNT = 5_000;
const EPAYCO_MAX_AMOUNT = 200_000;
const EPAYCO_AMOUNT_RANGE_ERROR =
  'El monto total de la compra debe estar entre COP 5.000 y COP 200.000 para pagar con ePayco.';

@Injectable()
export class EpaycoCheckoutService {
  private readonly logger = new Logger(EpaycoCheckoutService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly purchases: PurchasesService,
  ) {}

  async create(userId: number, reference: string): Promise<{ sessionId: string; test: true }> {
    const publicKey = this.config.get<string>('EPAYCO_PUBLIC_KEY')?.trim();
    const privateKey = this.config.get<string>('EPAYCO_PRIVATE_KEY')?.trim();
    const confirmation = this.config.get<string>('EPAYCO_CONFIRMATION_URL')?.trim();
    if (
      this.config.get<string>('EPAYCO_SANDBOX_ONLY') !== 'true' ||
      !publicKey || !privateKey || !confirmation || !this.isHttpsUrl(confirmation)
    ) {
      this.logger.error('ePayco sandbox checkout configuration is incomplete');
      throw new ServiceUnavailableException('Checkout de prueba no configurado');
    }

    const purchase = await this.purchases.findOwn(userId, reference);
    this.assertAvailable(purchase);
    const amount = Number(purchase.totalAmount);
    if (
      !Number.isFinite(amount) ||
      amount < EPAYCO_MIN_AMOUNT ||
      amount > EPAYCO_MAX_AMOUNT
    ) {
      throw new ConflictException(EPAYCO_AMOUNT_RANGE_ERROR);
    }

    let sessionId: unknown;
    try {
      const login = await axios.post<unknown>('https://apify.epayco.co/login', {}, {
        headers: {
          Authorization: `Basic ${Buffer.from(`${publicKey}:${privateKey}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        timeout: 5000,
        maxRedirects: 0,
      });
      const token = this.record(login.data)?.token;
      if (typeof token !== 'string' || !token) throw new Error('Invalid login response');
      const response = await axios.post<unknown>(
        'https://apify.epayco.co/payment/session/create',
        {
          checkout_version: '2',
          name: 'Entradas para partido',
          currency: purchase.currency,
          amount,
          invoice: purchase.reference,
          confirmation,
          method: 'POST',
        },
        {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          timeout: 5000,
          maxRedirects: 0,
        },
      );
      const envelope = this.record(response.data);
      if (envelope?.success !== true) throw new Error('Invalid session response');
      sessionId = this.record(envelope.data)?.sessionId;
      if (typeof sessionId !== 'string' || !/^[a-zA-Z0-9_-]{1,200}$/.test(sessionId)) {
        throw new Error('Invalid session ID');
      }
    } catch {
      this.logger.error('No fue posible crear la sesión de ePayco');
      throw new ServiceUnavailableException('No fue posible iniciar el checkout');
    }
    this.assertAvailable(await this.purchases.findOwn(userId, reference));
    return { sessionId, test: true };
  }

  private assertAvailable(purchase: Purchase): void {
    if (
      purchase.status !== PurchaseStatus.PENDING_PAYMENT ||
      purchase.expiresAt.getTime() <= Date.now() ||
      purchase.paymentAttempts?.some((attempt) =>
        attempt.status === 'OBSERVED' && [3, 7, 8].includes(attempt.providerResponseCode ?? -1))
    ) {
      throw new ConflictException('La reserva no está disponible para pago');
    }
  }

  private isHttpsUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password &&
        url.hostname !== 'localhost' && !url.hostname.endsWith('.localhost');
    } catch {
      return false;
    }
  }

  private record(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? value as Record<string, unknown> : undefined;
  }
}
