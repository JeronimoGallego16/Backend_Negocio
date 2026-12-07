import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates the bets table for match betting operations.
 */
export class CreateBets20261202210100 implements MigrationInterface {
  name = 'CreateBets20261202210100';

  /**
   * Creates the bets table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'bets',
        foreignKeys: [
          {
            name: 'fk_bets_fan',
            columnNames: ['fan_id'],
            referencedTableName: 'fans',
            referencedColumnNames: ['user_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
          {
            name: 'fk_bets_match',
            columnNames: ['match_id'],
            referencedTableName: 'matches',
            referencedColumnNames: ['match_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
          {
            name: 'fk_bets_fan_payment_method',
            columnNames: ['fan_payment_method_id'],
            referencedTableName: 'fan_payment_methods',
            referencedColumnNames: ['fan_payment_method_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
        columns: [
          {
            name: 'bet_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'fan_id', type: 'bigint', isNullable: false },
          { name: 'match_id', type: 'int', isNullable: false },
          { name: 'fan_payment_method_id', type: 'int', isNullable: false },
          {
            name: 'stake',
            type: 'decimal',
            precision: 12,
            scale: 2,
            isNullable: false,
          },
          { name: 'placed_at', type: 'datetime', isNullable: false },
          {
            name: 'odds',
            type: 'decimal',
            precision: 8,
            scale: 3,
            isNullable: false,
          },
          {
            name: 'selection',
            type: 'varchar',
            length: '100',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'PENDING'",
          },
          {
            name: 'payout_amount',
            type: 'decimal',
            precision: 12,
            scale: 2,
            isNullable: false,
            default: "'0.00'",
          },
          {
            name: 'settled_at',
            type: 'datetime',
            isNullable: true,
          },
        ],
      }),
      true,
    );
  }

  /**
   * Drops the bets table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('bets', true);
  }
}
