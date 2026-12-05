import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddPlayerUserId20261205000100 implements MigrationInterface {
  name = 'AddPlayerUserId20261205000100';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'players',
      new TableColumn({
        name: 'user_id',
        type: 'bigint',
        isNullable: true,
        isUnique: true,
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('players', 'user_id');
  }
}
