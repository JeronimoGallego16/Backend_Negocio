import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates the fan_payment_methods association table.
 */
export class CreateFanPaymentMethods20261202210050 implements MigrationInterface {
  name = 'CreateFanPaymentMethods20261202210050';

  /**
   * Creates the fan_payment_methods table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'fan_payment_methods',
        uniques: [
          {
            name: 'uq_fan_payment_methods_fan_alias',
            columnNames: ['fan_id', 'alias'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_fan_payment_methods_fan',
            columnNames: ['fan_id'],
            referencedTableName: 'fans',
            referencedColumnNames: ['user_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
          {
            name: 'fk_fan_payment_methods_payment_method',
            columnNames: ['payment_method_id'],
            referencedTableName: 'payment_methods',
            referencedColumnNames: ['payment_method_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
        columns: [
          {
            name: 'fan_payment_method_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'fan_id', type: 'bigint', isNullable: false },
          { name: 'payment_method_id', type: 'int', isNullable: false },
          { name: 'alias', type: 'varchar', length: '100', isNullable: false },
          {
            name: 'masked_reference',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'ACTIVE'",
          },
          {
            name: 'is_default',
            type: 'boolean',
            isNullable: false,
            default: false,
          },
        ],
      }),
      true,
    );
  }

  /**
   * Drops the fan_payment_methods table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('fan_payment_methods', true);
  }
}
