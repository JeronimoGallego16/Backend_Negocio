import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddExpectedMatchCount20261205000400 implements MigrationInterface {
  name = 'AddExpectedMatchCount20261205000400';

  async up(queryRunner: QueryRunner): Promise<void> {
    const columns: Array<{ DATA_TYPE: string; IS_NULLABLE: string }> = await queryRunner.query(
      `SELECT DATA_TYPE, IS_NULLABLE FROM information_schema.columns
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'phases'
         AND COLUMN_NAME = 'expected_match_count'`,
    );
    if (columns.length) {
      if (columns[0].DATA_TYPE !== 'int' || columns[0].IS_NULLABLE !== 'YES') {
        throw new Error('Existing phases.expected_match_count has an incompatible definition');
      }
      return;
    }
    await queryRunner.addColumn('phases', new TableColumn({
      name: 'expected_match_count',
      type: 'int',
      isNullable: true,
    }));
  }

  async down(): Promise<void> {
    throw new Error('Revert phases.expected_match_count manually after checking existing data');
  }
}
