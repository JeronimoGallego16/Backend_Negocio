/**
 * Conversation metadata visible to one of its participants.
 */
export class ChatConversationResponseDto {
  /**
   * Unique conversation identifier.
   */
  conversationId!: number;

  /**
   * Security-service user ID of the other participant.
   */
  otherUserId!: string;

  otherUserName!: string;

  /**
   * Time when the conversation was created.
   */
  createdAt!: Date;
}
