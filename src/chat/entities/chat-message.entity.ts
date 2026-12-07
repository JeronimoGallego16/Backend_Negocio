import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Stores a text message sent in a private conversation.
 */
@Entity('chat_messages')
@Index('ix_chat_messages_conversation_message', ['conversationId', 'messageId'])
export class ChatMessage {
  /**
   * Unique identifier for this message.
   */
  @PrimaryGeneratedColumn({ name: 'message_id', type: 'int' })
  messageId!: number;

  /**
   * Identifier of the conversation containing this message.
   */
  @Column({ name: 'conversation_id', type: 'int' })
  conversationId!: number;

  /**
   * Security-service user ID of the message sender.
   */
  @Column({ name: 'sender_user_id', type: 'bigint' })
  senderUserId!: string;

  /**
   * Plain-text message content.
   */
  @Column({ type: 'varchar', length: 2000 })
  content!: string;

  /**
   * Server timestamp when the message was persisted.
   */
  @CreateDateColumn({ name: 'sent_at', type: 'datetime' })
  sentAt!: Date;
}
