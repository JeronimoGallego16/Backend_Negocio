import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

/**
 * Request data for sending a chat message through Socket.IO.
 */
export class SendChatMessageDto {
  /**
   * Identifier of the existing conversation.
   */
  @IsInt()
  @Min(1)
  conversationId!: number;

  /**
   * Plain-text message content, limited to 2000 characters.
   */
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;
}
