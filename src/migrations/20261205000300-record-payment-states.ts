import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecordPaymentStates20261205000300 implements MigrationInterface {
  name = 'RecordPaymentStates20261205000300';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE payment_transactions
        ADD COLUMN provider_response_code int NULL,
        DROP CHECK chk_payment_status,
        ADD CONSTRAINT chk_payment_status CHECK
          (status IN ('ISSUED', 'REVIEW_REQUIRED', 'OBSERVED'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }]: Array<{ count: string }> = await queryRunner.query(
      "SELECT COUNT(*) AS count FROM payment_transactions WHERE status = 'OBSERVED' OR provider_response_code IS NOT NULL",
    );
    if (Number(count) > 0) throw new Error('Cannot discard recorded provider states');
    await queryRunner.query(`
      ALTER TABLE payment_transactions
        DROP COLUMN provider_response_code,
        DROP CHECK chk_payment_status,
        ADD CONSTRAINT chk_payment_status CHECK (status IN ('ISSUED', 'REVIEW_REQUIRED'))
    `);
  }
}
