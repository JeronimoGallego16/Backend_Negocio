import { MigrationInterface, QueryRunner, Table } from 'typeorm';

/**
 * Creates storage for two-party conversations and persistent chat messages.
 */
export class CreatePrivateChat20261206190000 implements MigrationInterface {
  name = 'CreatePrivateChat20261206190000';

  /**
   * Creates chat tables and enforces canonical, distinct participants.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the migration is applied.
   */
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'chat_conversations',
        columns: [
          {
            name: 'conversation_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'participant_a_user_id',
            type: 'bigint',
            isNullable: false,
          },
          {
            name: 'participant_b_user_id',
            type: 'bigint',
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [
          {
            name: 'uq_chat_conversations_participants',
            columnNames: ['participant_a_user_id', 'participant_b_user_id'],
          },
        ],
      }),
    );
    await queryRunner.query(`
      ALTER TABLE chat_conversations
      ADD CONSTRAINT chk_chat_conversations_distinct_participants
      CHECK (participant_a_user_id < participant_b_user_id)
    `);

    await queryRunner.createTable(
      new Table({
        name: 'chat_messages',
        columns: [
          {
            name: 'message_id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'conversation_id', type: 'int', isNullable: false },
          { name: 'sender_user_id', type: 'bigint', isNullable: false },
          {
            name: 'content',
            type: 'varchar',
            length: '2000',
            isNullable: false,
          },
          {
            name: 'sent_at',
            type: 'datetime',
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        indices: [
          {
            name: 'ix_chat_messages_conversation_message',
            columnNames: ['conversation_id', 'message_id'],
          },
        ],
        foreignKeys: [
          {
            name: 'fk_chat_messages_conversation',
            columnNames: ['conversation_id'],
            referencedTableName: 'chat_conversations',
            referencedColumnNames: ['conversation_id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
    );
  }

  /**
   * Removes chat tables in dependency order.
   *
   * @param queryRunner - TypeORM query runner.
   * @returns A promise that resolves when the migration is reverted.
   */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('chat_messages');
    await queryRunner.dropTable('chat_conversations');
  }
}
