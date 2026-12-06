import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreatePurchasesAndTickets20261204000200 implements MigrationInterface {
  name = 'CreatePurchasesAndTickets20261204000200';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'purchases',
        columns: [
          {
            name: 'purchase_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'reference',
            type: 'varchar',
            length: '36',
            isNullable: false,
          },
          { name: 'fan_user_id', type: 'bigint', isNullable: false },
          { name: 'match_id', type: 'int', isNullable: false },
          { name: 'locality_id', type: 'int', isNullable: false },
          { name: 'quantity', type: 'int', isNullable: false },
          {
            name: 'unit_price',
            type: 'decimal',
            precision: 12,
            scale: 2,
            isNullable: false,
          },
          {
            name: 'total_amount',
            type: 'decimal',
            precision: 13,
            scale: 2,
            isNullable: false,
          },
          { name: 'currency', type: 'varchar', length: '3', isNullable: false },
          { name: 'status', type: 'varchar', length: '20', isNullable: false },
          { name: 'expires_at', type: 'datetime', isNullable: false },
          {
            name: 'created_at',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [
          { name: 'uq_purchases_reference', columnNames: ['reference'] },
        ],
        indices: [
          {
            name: 'idx_purchases_capacity',
            columnNames: ['match_id', 'locality_id', 'status', 'expires_at'],
          },
          { name: 'idx_purchases_fan', columnNames: ['fan_user_id'] },
        ],
        foreignKeys: [
          {
            name: 'fk_purchases_fan',
            columnNames: ['fan_user_id'],
            referencedTableName: 'fans',
            referencedColumnNames: ['user_id'],
            onDelete: 'NO ACTION',
          },
          {
            name: 'fk_purchases_match',
            columnNames: ['match_id'],
            referencedTableName: 'matches',
            referencedColumnNames: ['match_id'],
            onDelete: 'NO ACTION',
          },
          {
            name: 'fk_purchases_locality',
            columnNames: ['locality_id'],
            referencedTableName: 'localities',
            referencedColumnNames: ['locality_id'],
            onDelete: 'NO ACTION',
          },
        ],
      }),
    );
    await queryRunner.createTable(
      new Table({
        name: 'tickets',
        columns: [
          {
            name: 'ticket_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'code', type: 'varchar', length: '36', isNullable: false },
          { name: 'purchase_id', type: 'int', isNullable: false },
        ],
        uniques: [{ name: 'uq_tickets_code', columnNames: ['code'] }],
        foreignKeys: [
          {
            name: 'fk_tickets_purchase',
            columnNames: ['purchase_id'],
            referencedTableName: 'purchases',
            referencedColumnNames: ['purchase_id'],
            onDelete: 'NO ACTION',
          },
        ],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('tickets');
    await queryRunner.dropTable('purchases');
  }
}
