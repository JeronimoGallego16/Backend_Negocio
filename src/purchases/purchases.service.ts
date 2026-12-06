import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { LocalityStatus } from '../localities/entities/locality.entity';
import { Match } from '../matches/entities/match.entity';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Purchase, PurchaseStatus } from './entities/purchase.entity';
import { PaymentTransaction } from './entities/payment-transaction.entity';

export interface PurchaseHistoryItem {
  reference: string;
  matchId: number;
  locality: { localityId: number; name: string };
  quantity: number;
  totalAmount: string;
  currency: string;
  status: PurchaseStatus;
  paymentAttempts: Array<{ status: string; providerResponseCode: number | null }>;
  tickets: Array<{ code: string }>;
}

@Injectable()
export class PurchasesService {
  constructor(
    @InjectRepository(Purchase)
    private readonly purchases: Repository<Purchase>,
  ) {}

  async findMine(userId: number): Promise<PurchaseHistoryItem[]> {
    const purchases = await this.purchases.find({
      where: { fanUserId: String(userId) },
      relations: { locality: true, tickets: true },
      order: { purchaseId: 'DESC' },
    });
    if (purchases.length === 0) return [];
    const attempts = await this.purchases.manager.find(PaymentTransaction, {
      where: { purchaseId: In(purchases.map((purchase) => purchase.purchaseId)) },
      order: { paymentTransactionId: 'ASC' },
    });
    return purchases.map((purchase) => ({
      reference: purchase.reference,
      matchId: purchase.matchId,
      locality: { localityId: purchase.localityId, name: purchase.locality.name },
      quantity: purchase.quantity,
      totalAmount: purchase.totalAmount,
      currency: purchase.currency,
      status: purchase.status,
      paymentAttempts: attempts.filter((attempt) => attempt.purchaseId === purchase.purchaseId)
        .map((attempt) => ({ status: attempt.status, providerResponseCode: attempt.providerResponseCode })),
      tickets: purchase.status === PurchaseStatus.REVIEW_REQUIRED
        ? [] : (purchase.tickets ?? []).map((ticket) => ({ code: ticket.code })),
    }));
  }

  async findOwn(userId: number, reference: string): Promise<Purchase> {
    const purchase = await this.purchases.findOne({
      where: { reference, fanUserId: String(userId) },
      relations: { tickets: true },
    });
    if (!purchase) throw ApplicationErrors.notFound('Purchase not found');
    const [{ expiresUtc, paidUtc }]: Array<{ expiresUtc: string; paidUtc: string | null }> = await this.purchases.manager.query(
      "SELECT DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresUtc, DATE_FORMAT(paid_at, '%Y-%m-%dT%H:%i:%s.000Z') AS paidUtc FROM purchases WHERE purchase_id = ?",
      [purchase.purchaseId],
    );
    purchase.expiresAt = new Date(expiresUtc);
    purchase.paidAt = paidUtc === null ? null : new Date(paidUtc);
    if (purchase.status === PurchaseStatus.REVIEW_REQUIRED) purchase.tickets = [];
    purchase.paymentAttempts = await this.purchases.manager.query(
      `SELECT status, provider_response_code AS providerResponseCode
       FROM payment_transactions WHERE purchase_id = ? ORDER BY payment_transaction_id`,
      [purchase.purchaseId],
    );
    return purchase;
  }

  async reserve(userId: number, dto: CreateReservationDto): Promise<Purchase> {
    if (
      !Number.isSafeInteger(dto.matchId) || dto.matchId < 1 ||
      !Number.isSafeInteger(dto.localityId) || dto.localityId < 1 ||
      !Number.isInteger(dto.quantity) || dto.quantity < 1 || dto.quantity > 3
    ) {
      throw ApplicationErrors.invalidInput('Invalid reservation data');
    }

    return this.purchases.manager.transaction('READ COMMITTED', async (manager) => {
      const fan = await manager.findOne(Fan, {
        where: { userId: String(userId) },
        lock: { mode: 'pessimistic_read' },
      });
      if (!fan || !fan.isActive) {
        throw ApplicationErrors.conflict('An active fan profile is required');
      }

      const match = await manager.findOne(Match, {
        where: { matchId: dto.matchId },
        lock: { mode: 'pessimistic_read' },
      });
      if (!match) throw ApplicationErrors.notFound('Match not found');
      if (match.state !== 'PROGRAMMED' || match.scenarioId === null) {
        throw ApplicationErrors.conflict('Match is not available for reservations');
      }

      const localities: Array<{
        scenario_id: number;
        capacity: number;
        status: string;
        ticket_price: string | null;
      }> = await manager.query(
        'SELECT scenario_id, capacity, status, ticket_price FROM localities WHERE locality_id = ? FOR UPDATE',
        [dto.localityId],
      );
      const locality = localities[0];
      if (!locality) throw ApplicationErrors.notFound('Locality not found');
      if (
        locality.scenario_id !== match.scenarioId ||
        locality.status !== LocalityStatus.ACTIVE ||
        locality.ticket_price === null ||
        !/^\d{1,10}\.\d{2}$/.test(locality.ticket_price) ||
        Number(locality.ticket_price) <= 0
      ) {
        throw ApplicationErrors.conflict('Locality is not available for this match');
      }

      const [{ reserved }]: Array<{ reserved: string }> = await manager.query(
        `SELECT COALESCE(SUM(quantity), 0) AS reserved
         FROM purchases
         WHERE match_id = ? AND locality_id = ?
           AND (status = ? OR (status = ? AND paid_at IS NOT NULL)
             OR (status = ? AND expires_at > UTC_TIMESTAMP()))`,
        [dto.matchId, dto.localityId, PurchaseStatus.PAID,
          PurchaseStatus.REVIEW_REQUIRED, PurchaseStatus.PENDING_PAYMENT],
      );
      if (Number(reserved) + dto.quantity > locality.capacity) {
        throw ApplicationErrors.conflict('Not enough capacity available');
      }

      const [whole, fraction] = locality.ticket_price.split('.');
      const cents = (BigInt(whole) * 100n + BigInt(fraction)) * BigInt(dto.quantity);
      const total = `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
      const reference = randomUUID();
      await manager.query(
        `INSERT INTO purchases
         (reference, fan_user_id, match_id, locality_id, quantity, unit_price,
          total_amount, currency, status, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'COP', ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))`,
        [reference, String(userId), dto.matchId, dto.localityId, dto.quantity,
          locality.ticket_price, total, PurchaseStatus.PENDING_PAYMENT],
      );
      const purchase = await manager.findOneByOrFail(Purchase, { reference });
      const [{ expiresUtc }]: Array<{ expiresUtc: string }> = await manager.query(
        "SELECT DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresUtc FROM purchases WHERE reference = ?",
        [reference],
      );
      purchase.expiresAt = new Date(expiresUtc);
      return purchase;
    });
  }
}
