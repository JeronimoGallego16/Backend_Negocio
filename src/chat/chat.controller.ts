import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/guards/security.guard';
import { ChatMessageQueryDto } from './dto/chat-message-query.dto';
import { ChatConversationResponseDto } from './dto/chat-conversation-response.dto';
import { ChatMessagePageResponseDto } from './dto/chat-message-page-response.dto';
import { StartChatDto } from './dto/start-chat.dto';
import { ChatService } from './chat.service';

/**
 * HTTP endpoints for starting conversations and reading chat history.
 */
@Controller('chats')
export class ChatController {
  /**
   * Creates the chat controller.
   *
   * @param chatService - Chat business logic.
   */
  constructor(private readonly chatService: ChatService) {}

  /**
   * Starts or reopens the conversation with the supplied recipient email.
   *
   * @param request - Authenticated HTTP request.
   * @param dto - Recipient email.
   * @returns Existing or newly created conversation metadata.
   */
  @Post()
  startConversation(
    @Req() request: AuthenticatedRequest,
    @Body() dto: StartChatDto,
  ): Promise<ChatConversationResponseDto> {
    return this.chatService.startConversation(request.authenticatedUserId, dto);
  }

  /**
   * Lists conversations belonging to the authenticated user.
   *
   * @param request - Authenticated HTTP request.
   * @returns The user's conversations ordered newest first.
   */
  @Get()
  findConversations(
    @Req() request: AuthenticatedRequest,
  ): Promise<ChatConversationResponseDto[]> {
    return this.chatService.findConversations(request.authenticatedUserId);
  }

  /**
   * Retrieves one chronological page of a conversation's messages.
   *
   * @param request - Authenticated HTTP request.
   * @param conversationId - Conversation identifier.
   * @param query - Page size and optional cursor.
   * @returns A page visible only to a conversation participant.
   */
  @Get(':conversationId/messages')
  findMessages(
    @Req() request: AuthenticatedRequest,
    @Param('conversationId', ParseIntPipe) conversationId: number,
    @Query() query: ChatMessageQueryDto,
  ): Promise<ChatMessagePageResponseDto> {
    return this.chatService.findMessages(
      request.authenticatedUserId,
      conversationId,
      query,
    );
  }
}
