import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates sports scenarios and their tournament assignment table.
 */
export class CreateScenariosAndTournamentScenarios20261128180000
  implements MigrationInterface
{
  name = 'CreateScenariosAndTournamentScenarios20261128180000';

  /**
   * Creates the scenarios and tournament-scenarios tables.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the tables are created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'scenarios',
        columns: [
          {
            name: 'scenario_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'name', type: 'varchar', length: '150', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'address', type: 'varchar', length: '255', isNullable: false },
          { name: 'city', type: 'varchar', length: '100', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'ACTIVE'",
          },
          { name: 'parent_scenario_id', type: 'int', isNullable: true },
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
        foreignKeys: [
          {
            name: 'fk_scenarios_parent',
            columnNames: ['parent_scenario_id'],
            referencedTableName: 'scenarios',
            referencedColumnNames: ['scenario_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'tournament_scenarios',
        columns: [
          {
            name: 'tournament_scenario_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'tournament_id', type: 'int', isNullable: false },
          { name: 'scenario_id', type: 'int', isNullable: false },
          {
            name: 'status',
            type: 'varchar',
            length: '20',
            isNullable: false,
            default: "'ASSIGNED'",
          },
          {
            name: 'assigned_at',
            type: 'datetime',
            isNullable: false,
            default: 'CURRENT_TIMESTAMP',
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
            name: 'uq_tournament_scenarios_tournament_scenario',
            columnNames: ['tournament_id', 'scenario_id'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_tournament_scenarios_tournament',
            columnNames: ['tournament_id'],
            referencedTableName: 'tournaments',
            referencedColumnNames: ['tournament_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
          {
            name: 'fk_tournament_scenarios_scenario',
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
   * Drops the assignment table before dropping its referenced scenarios table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when both tables are dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('tournament_scenarios');
    await queryRunner.dropTable('scenarios');
  }
}
