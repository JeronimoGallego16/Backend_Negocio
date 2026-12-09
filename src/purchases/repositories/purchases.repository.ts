import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { LocalityStatus } from '../../localities/entities/locality.entity';
import { Match, MatchState } from '../../matches/entities/match.entity';
import {
  PaymentTransaction,
  PaymentTransactionStatus,
} from '../entities/payment-transaction.entity';
import { Purchase, PurchaseStatus } from '../entities/purchase.entity';

/**
 * Handles database queries and persistence for purchases.
 */
@Injectable()
export class PurchasesRepository {
  /**
   * Creates the purchases repository.
   *
   * @param purchases - TypeORM repository for purchase records.
   */
  constructor(
    @InjectRepository(Purchase)
    private readonly purchases: Repository<Purchase>,
  ) {}

  /**
   * Reads the formatted expiration and payment timestamps for a purchase.
   *
   * @param purchaseId - Purchase identifier.
   * @returns The formatted timestamps returned by MySQL.
   */
  findDateFields(
    purchaseId: number,
  ): Promise<Array<{ expiresUtc: string; paidUtc: string | null }>> {
    return this.purchases.manager.query(
      "SELECT DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresUtc, DATE_FORMAT(paid_at, '%Y-%m-%dT%H:%i:%s.000Z') AS paidUtc FROM purchases WHERE purchase_id = ?",
      [purchaseId],
    );
  }

  /**
   * Finds payment-attempt details for a purchase.
   *
   * @param purchaseId - Purchase identifier.
   * @returns Payment-attempt status and provider response code.
   */
  findPaymentAttemptDetails(purchaseId: number): Promise<
    Array<{
      status: PaymentTransactionStatus;
      providerResponseCode: number | null;
    }>
  > {
    return this.purchases.manager.query(
      `SELECT status, provider_response_code AS providerResponseCode
       FROM payment_transactions WHERE purchase_id = ? ORDER BY payment_transaction_id`,
      [purchaseId],
    );
  }

  /**
   * Finds distinct fan identifiers with a paid purchase for a match.
   *
   * @param matchId - Match identifier.
   * @returns Raw distinct fan user identifiers.
   */
  findPaidFanUserIdsByMatch(
    matchId: number,
  ): Promise<Array<{ userId: string }>> {
    return this.purchases
      .createQueryBuilder('purchase')
      .select('DISTINCT purchase.fanUserId', 'userId')
      .where('purchase.matchId = :matchId', { matchId })
      .andWhere('purchase.status = :status', { status: PurchaseStatus.PAID })
      .getRawMany<{ userId: string }>();
  }

  /**
   * Finds distinct fan identifiers with paid purchases for finished matches involving the teams.
   *
   * @param teamIds - Team identifiers to search.
   * @param excludeMatchId - Match identifier to exclude.
   * @param sinceDate - Minimum paid-at date for purchases.
   * @returns Raw distinct fan user identifiers.
   */
  findPaidFanUserIdsByPreviousFinishedTeamMatches(
    teamIds: number[],
    excludeMatchId: number,
    sinceDate: Date,
  ): Promise<Array<{ userId: string }>> {
    return this.purchases
      .createQueryBuilder('purchase')
      .innerJoin(Match, 'match', 'match.matchId = purchase.matchId')
      .select('DISTINCT purchase.fanUserId', 'userId')
      .where('purchase.status = :status', { status: PurchaseStatus.PAID })
      .andWhere('purchase.paidAt IS NOT NULL')
      .andWhere('purchase.paidAt >= :sinceDate', { sinceDate })
      .andWhere('purchase.matchId <> :excludeMatchId', { excludeMatchId })
      .andWhere('match.state = :matchState', {
        matchState: MatchState.FINISHED,
      })
      .andWhere(
        '(match.home_team_id IN (:...teamIds) OR match.away_team_id IN (:...teamIds))',
        { teamIds },
      )
      .getRawMany<{ userId: string }>();
  }

  /**
   * Locks and reads the requested locality's reservation details.
   *
   * @param manager - Transaction entity manager.
   * @param localityId - Locality identifier.
   * @returns Matching locality details.
   */
  findLocalityForReservation(
    manager: EntityManager,
    localityId: number,
  ): Promise<
    Array<{
      scenario_id: number;
      capacity: number;
      status: LocalityStatus;
      ticket_price: string | null;
    }>
  > {
    return manager.query(
      'SELECT scenario_id, capacity, status, ticket_price FROM localities WHERE locality_id = ? FOR UPDATE',
      [localityId],
    );
  }

  /**
   * Reads the reserved ticket quantity for a match and locality.
   *
   * @param manager - Transaction entity manager.
   * @param matchId - Match identifier.
   * @param localityId - Locality identifier.
   * @returns The reserved ticket quantity as returned by MySQL.
   */
  findReservedQuantity(
    manager: EntityManager,
    matchId: number,
    localityId: number,
  ): Promise<Array<{ reserved: string }>> {
    return manager.query(
      `SELECT COALESCE(SUM(quantity), 0) AS reserved
       FROM purchases
       WHERE match_id = ? AND locality_id = ?
         AND (status = ? OR (status = ? AND paid_at IS NOT NULL)
           OR (status = ? AND expires_at > UTC_TIMESTAMP()))`,
      [
        matchId,
        localityId,
        PurchaseStatus.PAID,
        PurchaseStatus.REVIEW_REQUIRED,
        PurchaseStatus.PENDING_PAYMENT,
      ],
    );
  }

  /**
   * Locks and reads the capacity of a locality during payment settlement.
   *
   * @param manager - Transaction entity manager.
   * @param localityId - Locality identifier.
   * @returns The locality capacity, if it exists.
   */
  findLocalityCapacityForSettlement(
    manager: EntityManager,
    localityId: number,
  ): Promise<Array<{ capacity: number }>> {
    return manager.query(
      'SELECT capacity FROM localities WHERE locality_id = ? FOR UPDATE',
      [localityId],
    );
  }

  /**
   * Reads reserved quantity excluding the purchase being settled.
   *
   * @param manager - Transaction entity manager.
   * @param matchId - Match identifier.
   * @param localityId - Locality identifier.
   * @param excludePurchaseId - Purchase identifier to exclude.
   * @returns The reserved ticket quantity as returned by MySQL.
   */
  findReservedQuantityExcludingPurchase(
    manager: EntityManager,
    matchId: number,
    localityId: number,
    excludePurchaseId: number,
  ): Promise<Array<{ reserved: string }>> {
    return manager.query(
      `SELECT COALESCE(SUM(quantity), 0) AS reserved
       FROM purchases
       WHERE match_id = ? AND locality_id = ? AND purchase_id <> ?
         AND (status = ? OR (status = ? AND paid_at IS NOT NULL)
           OR (status = ? AND expires_at > UTC_TIMESTAMP()))`,
      [
        matchId,
        localityId,
        excludePurchaseId,
        PurchaseStatus.PAID,
        PurchaseStatus.REVIEW_REQUIRED,
        PurchaseStatus.PENDING_PAYMENT,
      ],
    );
  }

  /**
   * Inserts a payment transaction with the database's UTC timestamp.
   *
   * @param manager - Transaction entity manager.
   * @param transaction - Payment transaction data to persist.
   * @returns The insert result.
   */
  insertPaymentTransaction(
    manager: EntityManager,
    transaction: Pick<
      PaymentTransaction,
      | 'purchaseId'
      | 'providerReference'
      | 'providerTransactionId'
      | 'amount'
      | 'currency'
      | 'status'
      | 'providerResponseCode'
    >,
  ): Promise<unknown> {
    return manager.query(
      `INSERT INTO payment_transactions
       (purchase_id, provider_reference, provider_transaction_id, amount, currency, status, provider_response_code, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [
        transaction.purchaseId,
        transaction.providerReference,
        transaction.providerTransactionId,
        transaction.amount,
        transaction.currency,
        transaction.status,
        transaction.providerResponseCode,
      ],
    );
  }

  /**
   * Marks a purchase paid using the database's UTC timestamp.
   *
   * @param manager - Transaction entity manager.
   * @param purchaseId - Purchase identifier.
   * @returns The update result.
   */
  markPurchasePaid(
    manager: EntityManager,
    purchaseId: number,
  ): Promise<unknown> {
    return manager.query(
      'UPDATE purchases SET status = ?, paid_at = UTC_TIMESTAMP() WHERE purchase_id = ?',
      [PurchaseStatus.PAID, purchaseId],
    );
  }

  /**
   * Inserts a pending purchase reservation.
   *
   * @param manager - Transaction entity manager.
   * @param values - Reservation values to persist.
   * @returns The insert result.
   */
  insertReservation(
    manager: EntityManager,
    values: {
      reference: string;
      userId: number;
      matchId: number;
      localityId: number;
      quantity: number;
      unitPrice: string;
      total: string;
    },
  ): Promise<unknown> {
    return manager.query(
      `INSERT INTO purchases
       (reference, fan_user_id, match_id, locality_id, quantity, unit_price,
        total_amount, currency, status, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'COP', ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE))`,
      [
        values.reference,
        String(values.userId),
        values.matchId,
        values.localityId,
        values.quantity,
        values.unitPrice,
        values.total,
        PurchaseStatus.PENDING_PAYMENT,
      ],
    );
  }

  /**
   * Reads the formatted expiration timestamp for a reservation.
   *
   * @param manager - Transaction entity manager.
   * @param reference - Purchase reference.
   * @returns The formatted expiration timestamp.
   */
  findReservationExpiration(
    manager: EntityManager,
    reference: string,
  ): Promise<Array<{ expiresUtc: string }>> {
    return manager.query(
      "SELECT DATE_FORMAT(expires_at, '%Y-%m-%dT%H:%i:%s.000Z') AS expiresUtc FROM purchases WHERE reference = ?",
      [reference],
    );
  }
}
