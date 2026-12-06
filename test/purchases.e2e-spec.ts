import { randomInt, randomUUID } from 'crypto';
import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { ApplicationErrorCode } from '../src/common/errors/application-error';
import { PurchasesService } from '../src/purchases/purchases.service';
import { EpaycoConfirmationService, VerifiedEpaycoConfirmation } from '../src/purchases/epayco-confirmation.service';
import { PaymentSettlementService } from '../src/purchases/payment-settlement.service';

const isolated = process.env.DB_NAME === 'backend_negocio_test';

(isolated ? describe : describe.skip)('Reservations with MySQL', () => {
  let dataSource: DataSource;
  let service: PurchasesService;
  let settlement: PaymentSettlementService;
  let confirmations: EpaycoConfirmationService;
  let module: Awaited<ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>>;
  const suffix = randomUUID();
  const userId = randomInt(1000000000, 2000000000);
  const fanIds: number[] = [];
  const teamIds: number[] = [];
  let scenarioId: number | undefined;
  let matchId: number | undefined;
  let localityId: number | undefined;

  beforeAll(async () => {
    module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    dataSource = module.get(DataSource);
    service = module.get(PurchasesService);
    settlement = module.get(PaymentSettlementService);
    confirmations = module.get(EpaycoConfirmationService);
    for (const team of ['home', 'away']) {
      const result = await dataSource.query(
        'INSERT INTO teams (name, category) VALUES (?, ?)',
        [`test-${team}-${suffix}`, 'test'],
      );
      teamIds.push(result.insertId);
    }
    const scenario = await dataSource.query(
      'INSERT INTO scenarios (name, address, city) VALUES (?, ?, ?)',
      [`test-${suffix}`, 'test', 'test'],
    );
    scenarioId = scenario.insertId;
    const locality = await dataSource.query(
      'INSERT INTO localities (name, type, capacity, ticket_price, status, scenario_id) VALUES (?, ?, ?, ?, ?, ?)',
      [`test-${suffix}`, 'GENERAL', 3, '12500.25', 'ACTIVE', scenarioId],
    );
    localityId = locality.insertId;
    const match = await dataSource.query(
      'INSERT INTO matches (duration, state, home_team_id, away_team_id, scenario_id) VALUES (?, ?, ?, ?, ?)',
      ['90', 'PROGRAMMED', teamIds[0], teamIds[1], scenarioId],
    );
    matchId = match.insertId;
    for (let i = 0; i < 12; i++) {
      const id = userId + i;
      await dataSource.query('INSERT INTO fans (user_id, is_active) VALUES (?, ?)', [id, true]);
      fanIds.push(id);
    }
  }, 30000);

  beforeEach(async () => {
    await dataSource.query(
      'DELETE FROM tickets WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE match_id = ?)', [matchId],
    );
    await dataSource.query(
      'DELETE FROM payment_transactions WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE match_id = ?)', [matchId],
    );
    await dataSource.query('DELETE FROM purchases WHERE match_id = ?', [matchId]);
  });
  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (matchId !== undefined) {
        await dataSource.query(
          'DELETE FROM tickets WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE match_id = ?)',
          [matchId],
        );
        await dataSource.query(
          'DELETE FROM payment_transactions WHERE purchase_id IN (SELECT purchase_id FROM purchases WHERE match_id = ?)',
          [matchId],
        );
        await dataSource.query('DELETE FROM purchases WHERE match_id = ?', [matchId]);
        await dataSource.query('DELETE FROM matches WHERE match_id = ?', [matchId]);
      }
      if (localityId !== undefined) await dataSource.query('DELETE FROM localities WHERE locality_id = ?', [localityId]);
      if (scenarioId !== undefined) await dataSource.query('DELETE FROM scenarios WHERE scenario_id = ?', [scenarioId]);
      for (const id of teamIds) await dataSource.query('DELETE FROM teams WHERE team_id = ?', [id]);
      for (const id of fanIds) await dataSource.query('DELETE FROM fans WHERE user_id = ?', [id]);
      await module.close();
    }
  });

  it('prevents overselling under simultaneous reservations and releases expired capacity', async () => {
    const dto = { matchId: matchId!, localityId: localityId!, quantity: 1 };
    const results = await Promise.allSettled(
      fanIds.map((id) => service.reserve(id, dto)),
    );
    const accepted = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(accepted).toHaveLength(3);
    expect(rejected).toHaveLength(9);
    for (const result of rejected) {
      if (result.status === 'rejected') expect(result.reason).toMatchObject({ code: ApplicationErrorCode.CONFLICT });
    }
    const [rows] = await dataSource.query(
      `SELECT COUNT(*) AS count, SUM(quantity) AS quantity,
              MIN(TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS min_seconds,
              MAX(TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), expires_at)) AS max_seconds
       FROM purchases WHERE match_id = ? AND locality_id = ?`,
      [matchId, localityId],
    );
    expect(Number(rows.count)).toBe(3);
    expect(Number(rows.quantity)).toBe(3);
    expect(Number(rows.min_seconds)).toBeGreaterThanOrEqual(590);
    expect(Number(rows.max_seconds)).toBeLessThanOrEqual(600);

    const first = accepted[0];
    if (first.status !== 'fulfilled') throw new Error('Expected accepted reservation');
    expect(first.value).toMatchObject({
      status: 'PENDING_PAYMENT',
      unitPrice: '12500.25', totalAmount: '12500.25', currency: 'COP',
    });
    expect(fanIds.map(String)).toContain(first.value.fanUserId);
    await expect(service.findOwn(Number(first.value.fanUserId), first.value.reference))
      .resolves.toMatchObject({ reference: first.value.reference, tickets: [] });
    const otherFan = fanIds.find((id) => String(id) !== first.value.fanUserId)!;
    await expect(service.findOwn(otherFan, first.value.reference))
      .rejects.toMatchObject({ code: ApplicationErrorCode.NOT_FOUND });
    const [{ nowUtc }] = await dataSource.query(
      "SELECT DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%s.000Z') AS nowUtc",
    );
    const secondsRemaining = (first.value.expiresAt.getTime() - new Date(nowUtc).getTime()) / 1000;
    expect(secondsRemaining).toBeGreaterThanOrEqual(590);
    expect(secondsRemaining).toBeLessThanOrEqual(600);
    await dataSource.query('UPDATE purchases SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE purchase_id = ?', [first.value.purchaseId]);
    await expect(service.reserve(userId, dto)).resolves.toMatchObject({ status: 'PENDING_PAYMENT' });
    await expect(service.reserve(userId, dto)).rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
  }, 30000);

  it('validates purchase eligibility and keeps paid capacity occupied', async () => {
    const dto = { matchId: matchId!, localityId: localityId!, quantity: 3 };
    await expect(service.reserve(userId, { ...dto, quantity: 4 }))
      .rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    await dataSource.query('UPDATE fans SET is_active = 0 WHERE user_id = ?', [userId]);
    await expect(service.reserve(userId, dto))
      .rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
    await dataSource.query('UPDATE fans SET is_active = 1 WHERE user_id = ?', [userId]);
    await dataSource.query("UPDATE matches SET state = 'FINISHED' WHERE match_id = ?", [matchId]);
    await expect(service.reserve(userId, dto))
      .rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
    await dataSource.query("UPDATE matches SET state = 'PROGRAMMED' WHERE match_id = ?", [matchId]);
    await dataSource.query("UPDATE localities SET status = 'INACTIVE' WHERE locality_id = ?", [localityId]);
    await expect(service.reserve(userId, dto))
      .rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
    await dataSource.query("UPDATE localities SET status = 'ACTIVE' WHERE locality_id = ?", [localityId]);
    const purchase = await service.reserve(userId, dto);
    expect(purchase).toMatchObject({ quantity: 3, totalAmount: '37500.75' });
    await dataSource.query(
      "UPDATE purchases SET status = 'PAID', expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE purchase_id = ?",
      [purchase.purchaseId],
    );
    await expect(service.reserve(userId, { ...dto, quantity: 1 }))
      .rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
  }, 30000);

  it('issues tickets once for repeated confirmations and flags an extra payment', async () => {
    const purchase = await service.reserve(userId, { matchId: matchId!, localityId: localityId!, quantity: 2 });
    const verified: VerifiedEpaycoConfirmation = {
      reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: purchase.reference, amount: purchase.totalAmount, currency: 'COP', responseCode: 1,
    };
    const verify = jest.spyOn(confirmations, 'verify').mockResolvedValue(verified);
    const results = await Promise.all(Array.from({ length: 8 }, () => settlement.settle({})));
    expect(results).toEqual(Array(8).fill('ISSUED'));
    const fetched = await service.findOwn(userId, purchase.reference);
    expect(fetched.status).toBe('PAID');
    expect(fetched.paidAt).not.toBeNull();
    expect(fetched.tickets).toHaveLength(2);
    const history = await service.findMine(userId);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      reference: purchase.reference, matchId, quantity: 2, status: 'PAID',
      locality: { localityId, name: `test-${suffix}` },
      paymentAttempts: [{ status: 'ISSUED', providerResponseCode: 1 }],
    });
    expect(history[0].tickets).toHaveLength(2);
    expect(await service.findMine(userId + 1)).toEqual([]);
    const [count] = await dataSource.query('SELECT COUNT(*) AS n FROM payment_transactions WHERE purchase_id = ?', [purchase.purchaseId]);
    expect(Number(count.n)).toBe(1);

    verify.mockResolvedValue({ ...verified, reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}` });
    await expect(settlement.settle({})).resolves.toBe('REVIEW_REQUIRED');
    const after = await service.findOwn(userId, purchase.reference);
    expect(after.status).toBe('PAID');
    expect(after.tickets).toHaveLength(2);
    const [review] = await dataSource.query(
      "SELECT COUNT(*) AS n FROM payment_transactions WHERE purchase_id = ? AND status = 'REVIEW_REQUIRED'",
      [purchase.purchaseId],
    );
    expect(Number(review.n)).toBe(1);
  }, 30000);

  it('rechecks capacity for an approved payment after expiry', async () => {
    const dto = { matchId: matchId!, localityId: localityId!, quantity: 2 };
    const expired = await service.reserve(userId, dto);
    await dataSource.query('UPDATE purchases SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE purchase_id = ?', [expired.purchaseId]);
    await service.reserve(userId + 1, dto);
    const verified: VerifiedEpaycoConfirmation = {
      reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: expired.reference, amount: expired.totalAmount, currency: 'COP', responseCode: 1,
    };
    const verify = jest.spyOn(confirmations, 'verify').mockResolvedValue(verified);
    await expect(settlement.settle({})).resolves.toBe('REVIEW_REQUIRED');
    const review = await service.findOwn(userId, expired.reference);
    expect(review.status).toBe('REVIEW_REQUIRED');
    expect(review.tickets).toHaveLength(0);

    const another = await service.reserve(userId + 2, { ...dto, quantity: 1 });
    await dataSource.query('UPDATE purchases SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE purchase_id = ?', [another.purchaseId]);
    verify.mockResolvedValue({
      ...verified, reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: another.reference, amount: another.totalAmount,
    });
    await expect(settlement.settle({})).resolves.toBe('ISSUED');
    expect((await service.findOwn(userId + 2, another.reference)).tickets).toHaveLength(1);
  }, 30000);

  it('rejects a changed amount and records non-approved states without tickets', async () => {
    const purchase = await service.reserve(userId, { matchId: matchId!, localityId: localityId!, quantity: 1 });
    const verified: VerifiedEpaycoConfirmation = {
      reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: purchase.reference, amount: '1.00', currency: 'COP', responseCode: 1,
    };
    const verify = jest.spyOn(confirmations, 'verify').mockResolvedValue(verified);
    await expect(settlement.settle({})).rejects.toMatchObject({ status: 400 });
    verify.mockResolvedValue({ ...verified, amount: purchase.totalAmount, responseCode: 2 });
    await expect(settlement.settle({})).resolves.toBe('OBSERVED');
    const current = await service.findOwn(userId, purchase.reference);
    expect(current.status).toBe('PENDING_PAYMENT');
    expect(current.tickets).toHaveLength(0);
    const [count] = await dataSource.query('SELECT COUNT(*) AS n FROM payment_transactions WHERE purchase_id = ?', [purchase.purchaseId]);
    expect(Number(count.n)).toBe(1);
  }, 30000);

  it('processes a pending payment once approved and flags a later reversal', async () => {
    const purchase = await service.reserve(userId, { matchId: matchId!, localityId: localityId!, quantity: 3 });
    const verified: VerifiedEpaycoConfirmation = {
      reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: purchase.reference, amount: purchase.totalAmount, currency: 'COP', responseCode: 3,
    };
    const verify = jest.spyOn(confirmations, 'verify').mockResolvedValue(verified);
    await expect(settlement.settle({})).resolves.toBe('OBSERVED');
    await expect(settlement.settle({})).resolves.toBe('OBSERVED');
    expect(await service.findOwn(userId, purchase.reference)).toMatchObject({
      tickets: [], paymentAttempts: [{ status: 'OBSERVED', providerResponseCode: 3 }],
    });
    verify.mockResolvedValue({ ...verified, responseCode: 1 });
    await expect(settlement.settle({})).resolves.toBe('ISSUED');
    expect((await service.findOwn(userId, purchase.reference)).tickets).toHaveLength(3);
    verify.mockResolvedValue({ ...verified, responseCode: 6 });
    await expect(settlement.settle({})).resolves.toBe('REVIEW_REQUIRED');
    expect(await service.findOwn(userId, purchase.reference))
      .toMatchObject({ status: 'REVIEW_REQUIRED', tickets: [] });
    await expect(service.reserve(userId + 1, { matchId: matchId!, localityId: localityId!, quantity: 1 }))
      .rejects.toMatchObject({ code: ApplicationErrorCode.CONFLICT });
    verify.mockResolvedValue({ ...verified, responseCode: 1 });
    await expect(settlement.settle({})).resolves.toBe('REVIEW_REQUIRED');
  }, 30000);

  it('does not oversell when a late approval races a new reservation', async () => {
    const dto = { matchId: matchId!, localityId: localityId!, quantity: 3 };
    const expired = await service.reserve(userId, dto);
    await dataSource.query('UPDATE purchases SET expires_at = DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE purchase_id = ?', [expired.purchaseId]);
    jest.spyOn(confirmations, 'verify').mockResolvedValue({
      reference: `ref-${randomUUID()}`, transactionId: `tx-${randomUUID()}`,
      invoice: expired.reference, amount: expired.totalAmount, currency: 'COP', responseCode: 1,
    });
    const [payment, reservation] = await Promise.allSettled([
      settlement.settle({}),
      service.reserve(userId + 1, dto),
    ]);
    expect(payment.status).toBe('fulfilled');
    if (payment.status !== 'fulfilled') throw new Error('Expected processed payment');
    if (payment.value === 'ISSUED') {
      expect(reservation.status).toBe('rejected');
    } else {
      expect(payment.value).toBe('REVIEW_REQUIRED');
      expect(reservation.status).toBe('fulfilled');
    }
    const [capacity] = await dataSource.query(
      `SELECT COALESCE(SUM(quantity), 0) AS n FROM purchases
       WHERE match_id = ? AND locality_id = ?
         AND (status = 'PAID' OR (status = 'PENDING_PAYMENT' AND expires_at > UTC_TIMESTAMP()))`,
      [matchId, localityId],
    );
    expect(Number(capacity.n)).toBe(3);
  }, 30000);
});
