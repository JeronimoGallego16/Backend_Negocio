import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates localities belonging to sports scenarios.
 */
export class CreateLocalities20261128190000 implements MigrationInterface {
  name = 'CreateLocalities20261128190000';

  /**
   * Creates the localities table with scenario and uniqueness constraints.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'localities',
        columns: [
          {
            name: 'locality_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'scenario_id', type: 'int', isNullable: false },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          { name: 'type', type: 'varchar', length: '20', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'capacity', type: 'int', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'ACTIVE'",
          },
          {
            name: 'created_at',
            type: 'datetime',
            isNullable: false,
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updated_at',
            type: 'datetime',
            isNullable: false,
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [
          {
            name: 'uq_localities_scenario_name',
            columnNames: ['scenario_id', 'name'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_localities_scenario',
            columnNames: ['scenario_id'],
            referencedTableName: 'scenarios',
            referencedColumnNames: ['scenario_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
      }),
    );
  }

  /**
   * Drops the localities table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('localities');
  }
}
