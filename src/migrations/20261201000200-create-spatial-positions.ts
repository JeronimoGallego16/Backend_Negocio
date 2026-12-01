import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateSpatialPositions20261201000200 implements MigrationInterface {
  name = 'CreateSpatialPositions20261201000200';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'spatial_positions',
        columns: [
          {
            name: 'position_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'match_id', type: 'int' },
          { name: 'player_id', type: 'int', isNullable: true },
          { name: 'ball_id', type: 'int', isNullable: true },
          { name: 'x', type: 'double' },
          { name: 'y', type: 'double' },
          {
            name: 'recorded_at',
            type: 'datetime',
            precision: 6,
            default: 'CURRENT_TIMESTAMP(6)',
          },
        ],
        indices: [
          {
            name: 'ix_positions_match_recorded',
            columnNames: ['match_id', 'recorded_at'],
          },
          {
            name: 'ix_positions_player_recorded',
            columnNames: ['player_id', 'recorded_at'],
          },
          {
            name: 'ix_positions_ball_recorded',
            columnNames: ['ball_id', 'recorded_at'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_positions_match',
            columnNames: ['match_id'],
            referencedTableName: 'matches',
            referencedColumnNames: ['match_id'],
            onDelete: 'RESTRICT',
          },
          {
            name: 'fk_positions_player',
            columnNames: ['player_id'],
            referencedTableName: 'players',
            referencedColumnNames: ['player_id'],
            onDelete: 'RESTRICT',
          },
          {
            name: 'fk_positions_ball',
            columnNames: ['ball_id'],
            referencedTableName: 'balls',
            referencedColumnNames: ['ball_id'],
            onDelete: 'RESTRICT',
          },
        ],
      }),
    );
    await queryRunner.query(
      'ALTER TABLE spatial_positions ADD CONSTRAINT chk_positions_target CHECK ((player_id IS NULL) <> (ball_id IS NULL)), ADD CONSTRAINT chk_positions_coordinates CHECK (x >= 0 AND x <= 100 AND y >= 0 AND y <= 100)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('spatial_positions');
  }
}
