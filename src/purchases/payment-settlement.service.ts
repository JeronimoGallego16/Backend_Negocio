import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository } from 'typeorm';
import {
  EpaycoConfirmationService,
  VerifiedEpaycoConfirmation,
} from './epayco-confirmation.service';
import {
  PaymentTransaction,
  PaymentTransactionStatus,
} from './entities/payment-transaction.entity';
import { Purchase, PurchaseStatus } from './entities/purchase.entity';
import { Ticket } from '../tickets/entities/ticket.entity';
import { PurchasesRepository } from './repositories/purchases.repository';

@Injectable()
export class PaymentSettlementService {
  private readonly logger = new Logger(PaymentSettlementService.name);
  constructor(
    @InjectRepository(Purchase)
    private readonly purchases: Repository<Purchase>,
    private readonly confirmations: EpaycoConfirmationService,
    private readonly purchasesRepository: PurchasesRepository,
  ) {}

  async settle(input: unknown): Promise<PaymentTransactionStatus> {
    const verified = await this.confirmations.verify(input);
    return this.recordPayment(verified);
  }

  private async recordPayment(
    verified: VerifiedEpaycoConfirmation,
  ): Promise<PaymentTransactionStatus> {
    return this.purchases.manager.transaction(
      'READ COMMITTED',
      async (manager) => {
        const initial = await manager.findOneBy(Purchase, {
          reference: verified.invoice,
        });
        if (!initial) throw new NotFoundException('Compra no encontrada');

        const localities =
          await this.purchasesRepository.findLocalityCapacityForSettlement(
            manager,
            initial.localityId,
          );
        if (!localities[0])
          throw new NotFoundException('Localidad no encontrada');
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
          throw new BadRequestException(
            'El monto o la moneda no coinciden con la compra',
          );
        }

        const paymentTransactions = manager.getRepository(PaymentTransaction);
        const existing = await paymentTransactions.findOne({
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
            throw new BadRequestException(
              'La transacción ya pertenece a otro pago',
            );
          }
        }

        if (verified.responseCode !== 1) {
          if (existing) {
            const needsReview =
              existing.status === PaymentTransactionStatus.ISSUED;
            const status = needsReview
              ? PaymentTransactionStatus.REVIEW_REQUIRED
              : existing.status;
            await paymentTransactions.update(existing.paymentTransactionId, {
              status,
              providerResponseCode: verified.responseCode,
            });
            if (needsReview) {
              this.logger.error(
                `El pago de la compra ${purchase.reference} requiere revisión`,
              );
              await manager
                .getRepository(Purchase)
                .update(purchase.purchaseId, {
                  status: PurchaseStatus.REVIEW_REQUIRED,
                });
            }
            return status;
          }
          await this.purchasesRepository.insertPaymentTransaction(manager, {
            purchaseId: purchase.purchaseId,
            providerReference: verified.reference,
            providerTransactionId: verified.transactionId,
            amount: purchase.totalAmount,
            currency: purchase.currency,
            status: PaymentTransactionStatus.OBSERVED,
            providerResponseCode: verified.responseCode,
          });
          return PaymentTransactionStatus.OBSERVED;
        }

        if (existing && existing.status !== PaymentTransactionStatus.OBSERVED)
          return existing.status;
        const [{ reserved }] =
          await this.purchasesRepository.findReservedQuantityExcludingPurchase(
            manager,
            purchase.matchId,
            purchase.localityId,
            purchase.purchaseId,
          );
        const canIssue =
          purchase.status !== PurchaseStatus.PAID &&
          purchase.status !== PurchaseStatus.REVIEW_REQUIRED &&
          purchase.status !== PurchaseStatus.CANCELLED &&
          Number(reserved) + purchase.quantity <= localities[0].capacity;
        const status = canIssue
          ? PaymentTransactionStatus.ISSUED
          : PaymentTransactionStatus.REVIEW_REQUIRED;
        if (!canIssue)
          this.logger.error(
            `El pago de la compra ${purchase.reference} requiere revisión`,
          );

        if (existing) {
          await paymentTransactions.update(existing.paymentTransactionId, {
            status,
            providerResponseCode: verified.responseCode,
          });
        } else {
          await this.purchasesRepository.insertPaymentTransaction(manager, {
            purchaseId: purchase.purchaseId,
            providerReference: verified.reference,
            providerTransactionId: verified.transactionId,
            amount: purchase.totalAmount,
            currency: purchase.currency,
            status,
            providerResponseCode: verified.responseCode,
          });
        }
        if (canIssue) {
          await this.purchasesRepository.markPurchasePaid(
            manager,
            purchase.purchaseId,
          );
          for (let i = 0; i < purchase.quantity; i++) {
            await manager.getRepository(Ticket).insert({
              code: randomUUID(),
              purchaseId: purchase.purchaseId,
            });
          }
        } else if (purchase.status !== PurchaseStatus.PAID) {
          await manager.getRepository(Purchase).update(purchase.purchaseId, {
            status: PurchaseStatus.REVIEW_REQUIRED,
          });
        }
        return status;
      },
    );
  }

  private cents(value: string): bigint {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  }
}
