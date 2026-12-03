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
        columns: [
          {
            name: 'bet_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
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
