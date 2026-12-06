import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforcePurchaseChecks20261204000300 implements MigrationInterface {
  name = 'EnforcePurchaseChecks20261204000300';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE purchases
        ADD CONSTRAINT chk_purchases_quantity CHECK (quantity BETWEEN 1 AND 3),
        ADD CONSTRAINT chk_purchases_amounts
          CHECK (unit_price > 0 AND total_amount = unit_price * quantity),
        ADD CONSTRAINT chk_purchases_currency CHECK (currency = 'COP'),
        ADD CONSTRAINT chk_purchases_status
          CHECK (status IN ('PENDING_PAYMENT', 'PAID', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE purchases
        DROP CHECK chk_purchases_quantity,
        DROP CHECK chk_purchases_amounts,
        DROP CHECK chk_purchases_currency,
        DROP CHECK chk_purchases_status
    `);
  }
}
