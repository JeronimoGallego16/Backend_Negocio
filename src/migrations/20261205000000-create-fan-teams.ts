import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates the fan_teams association table.
 */
export class CreateFanTeams20261205000000 implements MigrationInterface {
  name = 'CreateFanTeams20261205000000';

  /**
   * Creates the fan_teams table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is created.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'fan_teams',
        uniques: [
          {
            name: 'uq_fan_teams_fan_team',
            columnNames: ['fan_user_id', 'team_id'],
          },
        ],
        indices: [
          {
            name: 'idx_fan_teams_team_id',
            columnNames: ['team_id'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_fan_teams_fan',
            columnNames: ['fan_user_id'],
            referencedTableName: 'fans',
            referencedColumnNames: ['user_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
          {
            name: 'fk_fan_teams_team',
            columnNames: ['team_id'],
            referencedTableName: 'teams',
            referencedColumnNames: ['team_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
        columns: [
          {
            name: 'fan_team_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'fan_user_id', type: 'bigint', isNullable: false },
          { name: 'team_id', type: 'int', isNullable: false },
        ],
      }),
      true,
    );
  }

  /**
   * Drops the fan_teams table.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the table is dropped.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('fan_teams', true);
  }
}
