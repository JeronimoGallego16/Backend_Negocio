import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates the payment_methods catalog table.
 */
export class CreatePaymentMethods20261202210000 implements MigrationInterface {
  name = 'CreatePaymentMethods20261202210000';

  /**
   * Creates the payment_methods table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'payment_methods',
        uniques: [
          { name: 'uq_payment_methods_name', columnNames: ['name'] },
        ],
        columns: [
          {
            name: 'payment_method_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          {
            name: 'description',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          { name: 'type', type: 'varchar', length: '30', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'ACTIVE'",
          },
        ],
      }),
      true,
    );
  }

  /**
   * Drops the payment_methods table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('payment_methods', true);
  }
}
