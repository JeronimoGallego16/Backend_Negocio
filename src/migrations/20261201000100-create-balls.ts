import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateBalls20261201000100 implements MigrationInterface {
  name = 'CreateBalls20261201000100';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'balls',
        columns: [
          {
            name: 'ball_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'match_id', type: 'int' },
          { name: 'is_active', type: 'boolean', default: true },
          {
            name: 'created_at',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [{ name: 'uq_balls_match_id', columnNames: ['match_id'] }],
        foreignKeys: [
          {
            name: 'fk_balls_match',
            columnNames: ['match_id'],
            referencedTableName: 'matches',
            referencedColumnNames: ['match_id'],
            onDelete: 'NO ACTION',
            onUpdate: 'NO ACTION',
          },
        ],
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('balls');
  }
}
