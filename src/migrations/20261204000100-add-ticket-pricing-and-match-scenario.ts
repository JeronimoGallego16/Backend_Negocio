import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
  TableForeignKey,
} from 'typeorm';

export class AddTicketPricingAndMatchScenario20261204000100 implements MigrationInterface {
  name = 'AddTicketPricingAndMatchScenario20261204000100';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'localities',
      new TableColumn({
        name: 'ticket_price',
        type: 'decimal',
        precision: 12,
        scale: 2,
        isNullable: true,
      }),
    );
    await queryRunner.addColumn(
      'matches',
      new TableColumn({ name: 'scenario_id', type: 'int', isNullable: true }),
    );
    await queryRunner.createForeignKey(
      'matches',
      new TableForeignKey({
        name: 'fk_matches_scenario',
        columnNames: ['scenario_id'],
        referencedTableName: 'scenarios',
        referencedColumnNames: ['scenario_id'],
        onDelete: 'NO ACTION',
      }),
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('matches', 'fk_matches_scenario');
    await queryRunner.dropColumn('matches', 'scenario_id');
    await queryRunner.dropColumn('localities', 'ticket_price');
  }
}
