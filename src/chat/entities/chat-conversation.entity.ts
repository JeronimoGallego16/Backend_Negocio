import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/**
 * Stores a private conversation between exactly two security-service users.
 */
@Entity('chat_conversations')
@Unique('uq_chat_conversations_participants', [
  'participantAUserId',
  'participantBUserId',
])
export class ChatConversation {
  /**
   * Unique identifier for this conversation.
   */
  @PrimaryGeneratedColumn({ name: 'conversation_id', type: 'int' })
  conversationId!: number;

  /**
   * The lower of the two participant user IDs, stored as a decimal string.
   */
  @Column({ name: 'participant_a_user_id', type: 'bigint' })
  participantAUserId!: string;

  /**
   * The higher of the two participant user IDs, stored as a decimal string.
   */
  @Column({ name: 'participant_b_user_id', type: 'bigint' })
  participantBUserId!: string;

  /**
   * Time when the conversation was first created.
   */
  @CreateDateColumn({ name: 'created_at', type: 'datetime' })
  createdAt!: Date;
}
