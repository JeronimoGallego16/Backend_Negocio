/**
 * Message data returned by REST or emitted through Socket.IO.
 */
export class ChatMessageResponseDto {
  /**
   * Unique message identifier.
   */
  messageId!: number;

  /**
   * Conversation containing this message.
   */
  conversationId!: number;

  /**
   * Security-service user ID of the sender.
   */
  senderUserId!: string;

  /**
   * Plain-text message content.
   */
  content!: string;

  /**
   * Server timestamp when the message was persisted.
   */
  sentAt!: Date;
}
