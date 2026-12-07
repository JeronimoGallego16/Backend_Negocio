import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { Player } from '../players/entities/player.entity';
import { ChatMessageQueryDto } from './dto/chat-message-query.dto';
import { ChatConversationResponseDto } from './dto/chat-conversation-response.dto';
import { ChatMessagePageResponseDto } from './dto/chat-message-page-response.dto';
import { ChatMessageResponseDto } from './dto/chat-message-response.dto';
import { SendChatMessageDto } from './dto/send-chat-message.dto';
import { StartChatDto } from './dto/start-chat.dto';
import {
  ChatRecipient,
  ChatRecipientDirectory,
} from './chat-recipient-directory.service';
import { ChatConversation } from './entities/chat-conversation.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatMapper } from './mappers/chat.mapper';

/**
 * Persisted message and participant data needed by the Socket.IO gateway.
 */
export interface ChatSendResult {
  message: ChatMessageResponseDto;
  participantUserIds: [string, string];
}

/**
 * Orchestrates private conversation and message business rules.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  /**
   * Creates the chat service.
   *
   * @param conversationRepository - Repository for private conversations.
   * @param messageRepository - Repository for persisted messages.
   * @param fanRepository - Repository used to validate active fan profiles.
   * @param playerRepository - Repository used to validate active player profiles.
   * @param recipientDirectory - Security-service user lookup client.
   * @param chatMapper - Mapper for chat entities and response DTOs.
   */
  constructor(
    @InjectRepository(ChatConversation)
    private readonly conversationRepository: Repository<ChatConversation>,
    @InjectRepository(ChatMessage)
    private readonly messageRepository: Repository<ChatMessage>,
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
    private readonly recipientDirectory: ChatRecipientDirectory,
    private readonly chatMapper: ChatMapper,
  ) {}

  /**
   * Starts or reopens the unique conversation for an email recipient.
   *
   * @param requesterUserId - Authenticated account user ID.
   * @param dto - Recipient email request.
   * @returns Existing or newly created conversation metadata.
   * @throws ForbiddenException When the requester has no active fan/player profile.
   */
  async startConversation(
    requesterUserId: number,
    dto: StartChatDto,
  ): Promise<ChatConversationResponseDto> {
    await this.assertCanChat(requesterUserId);

    const email = dto.recipientEmail.trim().toLowerCase();
    if (!email) {
      throw ApplicationErrors.invalidInput('Recipient email is required');
    }

    const recipient = await this.recipientDirectory.findByEmail(email);
    if (!recipient) {
      throw ApplicationErrors.notFound('Recipient is unavailable');
    }
    if (recipient.userId === requesterUserId) {
      throw ApplicationErrors.invalidInput(
        'A user cannot start a conversation with themselves',
      );
    }
    if (!(await this.isAvailableRecipient(recipient))) {
      throw ApplicationErrors.notFound('Recipient is unavailable');
    }

    const requesterId = String(requesterUserId);
    const recipientId = String(recipient.userId);
    const [participantAUserId, participantBUserId] =
      BigInt(requesterId) < BigInt(recipientId)
        ? [requesterId, recipientId]
        : [recipientId, requesterId];

    const existing = await this.conversationRepository.findOne({
      where: { participantAUserId, participantBUserId },
    });
    if (existing) {
      return this.chatMapper.toConversationResponse(
        existing,
        requesterId,
        recipient.name,
      );
    }

    const conversation = this.chatMapper.toConversation(
      participantAUserId,
      participantBUserId,
    );
    try {
      const saved = await this.conversationRepository.save(conversation);
      return this.chatMapper.toConversationResponse(
        saved,
        requesterId,
        recipient.name,
      );
    } catch (error: unknown) {
      if (!ApplicationErrors.isDuplicateKeyViolation(error)) throw error;

      const concurrentlyCreated = await this.conversationRepository.findOne({
        where: { participantAUserId, participantBUserId },
      });
      if (!concurrentlyCreated) throw error;
      return this.chatMapper.toConversationResponse(
        concurrentlyCreated,
        requesterId,
        recipient.name,
      );
    }
  }

  /**
   * Lists conversations belonging to the authenticated user.
   *
   * @param requesterUserId - Authenticated account user ID.
   * @returns Conversations ordered from newest to oldest.
   * @throws ForbiddenException When the requester has no active fan/player profile.
   */
  async findConversations(
    requesterUserId: number,
  ): Promise<ChatConversationResponseDto[]> {
    await this.assertCanChat(requesterUserId);
    const userId = String(requesterUserId);
    const conversations = await this.conversationRepository.find({
      where: [{ participantAUserId: userId }, { participantBUserId: userId }],
      order: { createdAt: 'DESC', conversationId: 'DESC' },
    });
    const otherUserIds = conversations.map((conversation) =>
      conversation.participantAUserId === userId
        ? conversation.participantBUserId
        : conversation.participantAUserId,
    );
    const names = await this.recipientDirectory.findNamesByUserIds(otherUserIds);
    return conversations.map((conversation) =>
      this.chatMapper.toConversationResponse(
        conversation,
        userId,
        names.get(
          conversation.participantAUserId === userId
            ? conversation.participantBUserId
            : conversation.participantAUserId,
        ) ?? 'Unavailable contact',
      ),
    );
  }

  /**
   * Retrieves a chronological page of messages after checking membership.
   *
   * @param requesterUserId - Authenticated account user ID.
   * @param conversationId - Requested conversation identifier.
   * @param query - Page size and optional older-message cursor.
   * @returns A chronological message page and the next older cursor.
   * @throws ApplicationError When the requester is not a conversation participant.
   */
  async findMessages(
    requesterUserId: number,
    conversationId: number,
    query: ChatMessageQueryDto,
  ): Promise<ChatMessagePageResponseDto> {
    await this.assertCanChat(requesterUserId);
    await this.findConversationForParticipant(
      conversationId,
      String(requesterUserId),
    );

    const where = query.beforeMessageId
      ? {
          conversationId,
          messageId: LessThan(query.beforeMessageId),
        }
      : { conversationId };
    const messages = await this.messageRepository.find({
      where,
      order: { messageId: 'DESC' },
      take: query.limit + 1,
    });
    const hasOlderPage = messages.length > query.limit;
    const pageMessages = messages.slice(0, query.limit).reverse();

    return Object.assign(new ChatMessagePageResponseDto(), {
      items: this.chatMapper.toMessageResponseList(pageMessages),
      nextBeforeMessageId: hasOlderPage
        ? (pageMessages[0]?.messageId ?? null)
        : null,
    });
  }

  /**
   * Validates participant access, stores a message, and returns delivery data.
   *
   * @param senderUserId - Authenticated account user ID.
   * @param dto - Conversation and text content to send.
   * @returns Persisted message and both participant IDs for gateway delivery.
   * @throws ApplicationError When the conversation is missing or content is invalid.
   * @throws ForbiddenException When the sender has no active fan/player profile.
   */
  async sendMessage(
    senderUserId: number,
    dto: SendChatMessageDto,
  ): Promise<ChatSendResult> {
    await this.assertCanChat(senderUserId);
    const conversation = await this.findConversationForParticipant(
      dto.conversationId,
      String(senderUserId),
    );
    const content = dto.content.trim();
    if (!content) {
      throw ApplicationErrors.invalidInput('Message content cannot be empty');
    }
    if (content.length > 2000) {
      throw ApplicationErrors.invalidInput(
        'Message content cannot exceed 2000 characters',
      );
    }

    const saved = await this.messageRepository.save(
      this.chatMapper.toMessage(
        conversation.conversationId,
        String(senderUserId),
        content,
      ),
    );
    return {
      message: this.chatMapper.toMessageResponse(saved),
      participantUserIds: [
        conversation.participantAUserId,
        conversation.participantBUserId,
      ],
    };
  }

  /**
   * Confirms that the user has an active fan or player profile.
   *
   * @param userId - Authenticated account user ID.
   * @returns A promise that resolves when the user can use chat.
   * @throws ForbiddenException When no active eligible profile exists.
   */
  async assertCanChat(userId: number): Promise<void> {
    const id = String(userId);
    const [fan, player] = await Promise.all([
      this.fanRepository.findOneBy({ userId: id }),
      this.playerRepository.findOneBy({ userId: id }),
    ]);
    if (fan?.isActive || player?.active) return;

    this.logger.warn(
      'Chat access denied for an account without an active profile',
    );
    throw new ForbiddenException('An active fan or player profile is required');
  }

  /**
   * Checks that the directory result matches an active local recipient profile.
   *
   * @param recipient - Directory identity to validate.
   * @returns Whether the account has an active profile of the reported type.
   */
  private async isAvailableRecipient(
    recipient: ChatRecipient,
  ): Promise<boolean> {
    const userId = String(recipient.userId);
    if (recipient.profileType === 'FAN') {
      const fan = await this.fanRepository.findOneBy({ userId });
      return fan?.isActive === true;
    }

    const player = await this.playerRepository.findOneBy({ userId });
    return player?.active === true;
  }

  /**
   * Loads a conversation only when the requester is one of its two participants.
   *
   * @param conversationId - Conversation to load.
   * @param requesterUserId - Authenticated account user ID.
   * @returns The authorized conversation.
   * @throws ApplicationError When the conversation does not exist or is not accessible.
   */
  private async findConversationForParticipant(
    conversationId: number,
    requesterUserId: string,
  ): Promise<ChatConversation> {
    const conversation = await this.conversationRepository.findOne({
      where: [
        { conversationId, participantAUserId: requesterUserId },
        { conversationId, participantBUserId: requesterUserId },
      ],
    });
    if (!conversation) {
      throw ApplicationErrors.notFound('Conversation is unavailable');
    }
    return conversation;
  }
}
