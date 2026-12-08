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
import { PurchasesRepository } from './repositories/purchases.repository';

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
    private readonly purchasesRepository: PurchasesRepository,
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
    const [{ expiresUtc, paidUtc }] = await this.purchasesRepository.findDateFields(
      purchase.purchaseId,
    );
    purchase.expiresAt = new Date(expiresUtc);
    purchase.paidAt = paidUtc === null ? null : new Date(paidUtc);
    if (purchase.status === PurchaseStatus.REVIEW_REQUIRED) purchase.tickets = [];
    purchase.paymentAttempts = await this.purchasesRepository.findPaymentAttemptDetails(
      purchase.purchaseId,
    );
    return purchase;
  }

  /**
   * Finds distinct fan user identifiers with a paid purchase for a match.
   *
   * @param matchId - Match identifier.
   * @returns Distinct fan user identifiers with paid purchases.
   */
  async findDistinctPaidFanUserIdsByMatch(matchId: number): Promise<number[]> {
    const rows = await this.purchasesRepository.findPaidFanUserIdsByMatch(matchId);
    return rows
      .map((row) => Number(row.userId))
      .filter((userId) => Number.isSafeInteger(userId) && userId > 0);
  }

  /**
   * Finds distinct fan user identifiers with paid purchases for previous finished matches of the given teams.
   *
   * @param teamIds - Team identifiers to search.
   * @param excludeMatchId - Match identifier to exclude from the search.
   * @param sinceDate - Minimum paid-at date for purchases.
   * @returns Distinct fan user identifiers with matching historical paid purchases.
   */
  async findDistinctPaidFanUserIdsByPreviousFinishedTeamMatches(
    teamIds: number[],
    excludeMatchId: number,
    sinceDate: Date,
  ): Promise<number[]> {
    const uniqueTeamIds = [...new Set(teamIds.filter((id) => Number.isInteger(id) && id > 0))];
    if (uniqueTeamIds.length === 0) {
      return [];
    }

    const rows = await this.purchasesRepository.findPaidFanUserIdsByPreviousFinishedTeamMatches(
      uniqueTeamIds,
      excludeMatchId,
      sinceDate,
    );

    return rows
      .map((row) => Number(row.userId))
      .filter((userId) => Number.isSafeInteger(userId) && userId > 0);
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

      const localities = await this.purchasesRepository.findLocalityForReservation(
        manager,
        dto.localityId,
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

      const [{ reserved }] = await this.purchasesRepository.findReservedQuantity(
        manager,
        dto.matchId,
        dto.localityId,
      );
      if (Number(reserved) + dto.quantity > locality.capacity) {
        throw ApplicationErrors.conflict('Not enough capacity available');
      }

      const [whole, fraction] = locality.ticket_price.split('.');
      const cents = (BigInt(whole) * 100n + BigInt(fraction)) * BigInt(dto.quantity);
      const total = `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
      const reference = randomUUID();
      await this.purchasesRepository.insertReservation(manager, {
        reference,
        userId,
        matchId: dto.matchId,
        localityId: dto.localityId,
        quantity: dto.quantity,
        unitPrice: locality.ticket_price,
        total,
      });
      const purchase = await manager.findOneByOrFail(Purchase, { reference });
      const [{ expiresUtc }] = await this.purchasesRepository.findReservationExpiration(
        manager,
        reference,
      );
      purchase.expiresAt = new Date(expiresUtc);
      return purchase;
    });
  }
}
