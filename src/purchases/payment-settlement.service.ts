import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import {
  EpaycoConfirmationService,
  VerifiedEpaycoConfirmation,
} from './epayco-confirmation.service';
import { PaymentTransaction, PaymentTransactionStatus } from './entities/payment-transaction.entity';
import { Purchase, PurchaseStatus } from './entities/purchase.entity';

@Injectable()
export class PaymentSettlementService {
  private readonly logger = new Logger(PaymentSettlementService.name);
  constructor(
    @InjectRepository(Purchase) private readonly purchases: Repository<Purchase>,
    private readonly confirmations: EpaycoConfirmationService,
  ) {}

  async settle(input: unknown): Promise<PaymentTransactionStatus> {
    const verified = await this.confirmations.verify(input);
    return this.recordPayment(verified);
  }

  private async recordPayment(
    verified: VerifiedEpaycoConfirmation,
  ): Promise<PaymentTransactionStatus> {
    return this.purchases.manager.transaction('READ COMMITTED', async (manager) => {
      const initial = await manager.findOneBy(Purchase, { reference: verified.invoice });
      if (!initial) throw new NotFoundException('Compra no encontrada');

      const localities: Array<{ capacity: number }> = await manager.query(
        'SELECT capacity FROM localities WHERE locality_id = ? FOR UPDATE',
        [initial.localityId],
      );
      if (!localities[0]) throw new NotFoundException('Localidad no encontrada');
      const purchase = await manager.findOne(Purchase, {
        where: { purchaseId: initial.purchaseId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!purchase) throw new NotFoundException('Compra no encontrada');
      if (
        purchase.reference !== verified.invoice ||
        purchase.currency !== verified.currency ||
        this.cents(purchase.totalAmount) !== this.cents(verified.amount)
      ) {
        throw new BadRequestException('El monto o la moneda no coinciden con la compra');
      }

      const existing = await manager.findOne(PaymentTransaction, {
        where: [
          { providerReference: verified.reference },
          { providerTransactionId: verified.transactionId },
        ],
      });
      if (existing) {
        if (
          existing.purchaseId !== purchase.purchaseId ||
          existing.providerReference !== verified.reference ||
          existing.providerTransactionId !== verified.transactionId
        ) {
          throw new BadRequestException('La transacción ya pertenece a otro pago');
        }
      }

      if (verified.responseCode !== 1) {
        if (existing) {
          const needsReview = existing.status === PaymentTransactionStatus.ISSUED;
          const status = needsReview ? PaymentTransactionStatus.REVIEW_REQUIRED : existing.status;
          await manager.query(
            'UPDATE payment_transactions SET status = ?, provider_response_code = ? WHERE payment_transaction_id = ?',
            [status, verified.responseCode, existing.paymentTransactionId],
          );
          if (needsReview) {
            this.logger.error(`El pago de la compra ${purchase.reference} requiere revisión`);
            await manager.query(
              'UPDATE purchases SET status = ? WHERE purchase_id = ?',
              [PurchaseStatus.REVIEW_REQUIRED, purchase.purchaseId],
            );
          }
          return status;
        }
        await manager.query(
          `INSERT INTO payment_transactions
           (purchase_id, provider_reference, provider_transaction_id, amount, currency, status, provider_response_code, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
          [purchase.purchaseId, verified.reference, verified.transactionId, purchase.totalAmount,
            purchase.currency, PaymentTransactionStatus.OBSERVED, verified.responseCode],
        );
        return PaymentTransactionStatus.OBSERVED;
      }

      if (existing && existing.status !== PaymentTransactionStatus.OBSERVED) return existing.status;
      const [{ reserved }]: Array<{ reserved: string }> = await manager.query(
        `SELECT COALESCE(SUM(quantity), 0) AS reserved
         FROM purchases
         WHERE match_id = ? AND locality_id = ? AND purchase_id <> ?
           AND (status = ? OR (status = ? AND paid_at IS NOT NULL)
             OR (status = ? AND expires_at > UTC_TIMESTAMP()))`,
        [purchase.matchId, purchase.localityId, purchase.purchaseId,
          PurchaseStatus.PAID, PurchaseStatus.REVIEW_REQUIRED, PurchaseStatus.PENDING_PAYMENT],
      );
      const canIssue =
        purchase.status !== PurchaseStatus.PAID &&
        purchase.status !== PurchaseStatus.REVIEW_REQUIRED &&
        purchase.status !== PurchaseStatus.CANCELLED &&
        Number(reserved) + purchase.quantity <= localities[0].capacity;
      const status = canIssue
        ? PaymentTransactionStatus.ISSUED
        : PaymentTransactionStatus.REVIEW_REQUIRED;
      if (!canIssue) this.logger.error(`El pago de la compra ${purchase.reference} requiere revisión`);

      if (existing) {
        await manager.query(
          'UPDATE payment_transactions SET status = ?, provider_response_code = ? WHERE payment_transaction_id = ?',
          [status, verified.responseCode, existing.paymentTransactionId],
        );
      } else {
        await manager.query(
          `INSERT INTO payment_transactions
           (purchase_id, provider_reference, provider_transaction_id, amount, currency, status, provider_response_code, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
          [purchase.purchaseId, verified.reference, verified.transactionId,
            purchase.totalAmount, purchase.currency, status, verified.responseCode],
        );
      }
      if (canIssue) {
        await manager.query(
          "UPDATE purchases SET status = ?, paid_at = UTC_TIMESTAMP() WHERE purchase_id = ?",
          [PurchaseStatus.PAID, purchase.purchaseId],
        );
        for (let i = 0; i < purchase.quantity; i++) {
          await manager.query(
            'INSERT INTO tickets (code, purchase_id) VALUES (?, ?)',
            [randomUUID(), purchase.purchaseId],
          );
        }
      } else if (purchase.status !== PurchaseStatus.PAID) {
        await manager.query(
          'UPDATE purchases SET status = ? WHERE purchase_id = ?',
          [PurchaseStatus.REVIEW_REQUIRED, purchase.purchaseId],
        );
      }
      return status;
    });
  }

  private cents(value: string): bigint {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  }
}
