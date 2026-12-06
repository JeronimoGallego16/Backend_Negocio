import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePaymentTransactions20261205000200 implements MigrationInterface {
  name = 'CreatePaymentTransactions20261205000200';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE purchases
        ADD COLUMN paid_at datetime NULL,
        DROP CHECK chk_purchases_status,
        ADD CONSTRAINT chk_purchases_status CHECK
          (status IN ('PENDING_PAYMENT', 'PAID', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED', 'REVIEW_REQUIRED'))
    `);
    await queryRunner.createTable(new Table({
      name: 'payment_transactions',
      columns: [
        { name: 'payment_transaction_id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
        { name: 'purchase_id', type: 'int' },
        { name: 'provider_reference', type: 'varchar', length: '100' },
        { name: 'provider_transaction_id', type: 'varchar', length: '100' },
        { name: 'amount', type: 'decimal', precision: 13, scale: 2 },
        { name: 'currency', type: 'varchar', length: '3' },
        { name: 'status', type: 'varchar', length: '20' },
        { name: 'recorded_at', type: 'datetime' },
      ],
      uniques: [
        { name: 'uq_payment_provider_reference', columnNames: ['provider_reference'] },
        { name: 'uq_payment_provider_transaction', columnNames: ['provider_transaction_id'] },
      ],
      foreignKeys: [{
        name: 'fk_payment_purchase',
        columnNames: ['purchase_id'],
        referencedTableName: 'purchases',
        referencedColumnNames: ['purchase_id'],
        onDelete: 'NO ACTION',
      }],
    }));
    await queryRunner.query(`
      ALTER TABLE payment_transactions
        ADD CONSTRAINT chk_payment_status CHECK (status IN ('ISSUED', 'REVIEW_REQUIRED')),
        ADD CONSTRAINT chk_payment_currency CHECK (currency = 'COP'),
        ADD CONSTRAINT chk_payment_amount CHECK (amount > 0)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ paymentCount }] = await queryRunner.query(
      'SELECT COUNT(*) AS paymentCount FROM payment_transactions',
    );
    if (Number(paymentCount) > 0) {
      throw new Error('Cannot revert while payment transactions exist');
    }
    const [{ reviewCount }] = await queryRunner.query(
      "SELECT COUNT(*) AS reviewCount FROM purchases WHERE status = 'REVIEW_REQUIRED'",
    );
    if (Number(reviewCount) > 0) {
      throw new Error('Cannot revert while purchases require payment review');
    }
    await queryRunner.dropTable('payment_transactions');
    await queryRunner.query(`
      ALTER TABLE purchases
        DROP COLUMN paid_at,
        DROP CHECK chk_purchases_status,
        ADD CONSTRAINT chk_purchases_status CHECK
          (status IN ('PENDING_PAYMENT', 'PAID', 'PAYMENT_FAILED', 'CANCELLED', 'EXPIRED'))
    `);
  }
}
