import { ChatMessageResponseDto } from './chat-message-response.dto';

/**
 * Paginated conversation history in chronological order.
 */
export class ChatMessagePageResponseDto {
  /**
   * Messages in ascending chronological order.
   */
  items!: ChatMessageResponseDto[];

  /**
   * Cursor for the next older page, or null when the history is exhausted.
   */
  nextBeforeMessageId!: number | null;
}
