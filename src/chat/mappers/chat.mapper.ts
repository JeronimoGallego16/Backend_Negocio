import { Injectable } from '@nestjs/common';
import { ChatConversationResponseDto } from '../dto/chat-conversation-response.dto';
import { ChatMessageResponseDto } from '../dto/chat-message-response.dto';
import { ChatConversation } from '../entities/chat-conversation.entity';
import { ChatMessage } from '../entities/chat-message.entity';

/**
 * Maps chat persistence entities to response DTOs and creates new entities.
 */
@Injectable()
export class ChatMapper {
  /**
   * Creates a conversation entity with the participant IDs in canonical order.
   *
   * @param participantAUserId - First participant's canonical user ID.
   * @param participantBUserId - Second participant's canonical user ID.
   * @returns A new conversation entity.
   */
  toConversation(
    participantAUserId: string,
    participantBUserId: string,
  ): ChatConversation {
    return Object.assign(new ChatConversation(), {
      participantAUserId,
      participantBUserId,
    });
  }

  /**
   * Maps a conversation to metadata for the requesting participant.
   *
   * @param conversation - Conversation entity to map.
   * @param requesterUserId - Authenticated user ID.
   * @returns Conversation metadata without exposing the other participant's email.
   */
  toConversationResponse(
    conversation: ChatConversation,
    requesterUserId: string,
    otherUserName: string,
  ): ChatConversationResponseDto {
    return Object.assign(new ChatConversationResponseDto(), {
      conversationId: conversation.conversationId,
      otherUserId:
        conversation.participantAUserId === requesterUserId
          ? conversation.participantBUserId
          : conversation.participantAUserId,
      otherUserName,
      createdAt: conversation.createdAt,
    });
  }

  /**
   * Creates a message entity using the authenticated sender identity.
   *
   * @param conversationId - Conversation containing the message.
   * @param senderUserId - Authenticated sender's security-service user ID.
   * @param content - Validated message content.
   * @returns A new chat message entity.
   */
  toMessage(
    conversationId: number,
    senderUserId: string,
    content: string,
  ): ChatMessage {
    return Object.assign(new ChatMessage(), {
      conversationId,
      senderUserId,
      content,
    });
  }

  /**
   * Maps a message entity to its public response representation.
   *
   * @param message - Message entity to map.
   * @returns A message response DTO.
   */
  toMessageResponse(message: ChatMessage): ChatMessageResponseDto {
    return Object.assign(new ChatMessageResponseDto(), {
      messageId: message.messageId,
      conversationId: message.conversationId,
      senderUserId: message.senderUserId,
      content: message.content,
      sentAt: message.sentAt,
    });
  }

  /**
   * Maps message entities to response DTOs.
   *
   * @param messages - Message entities to map.
   * @returns Message response DTOs in the same order as the input.
   */
  toMessageResponseList(messages: ChatMessage[]): ChatMessageResponseDto[] {
    return messages.map((message) => this.toMessageResponse(message));
  }
}
