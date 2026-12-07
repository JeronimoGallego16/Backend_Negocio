import { jest } from '@jest/globals';
import { Repository } from 'typeorm';
import { ApplicationErrorCode } from '../common/errors/application-error';
import { Fan } from '../fans/entities/fan.entity';
import { Player } from '../players/entities/player.entity';
import { ChatRecipientDirectory } from './chat-recipient-directory.service';
import { ChatConversation } from './entities/chat-conversation.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatService } from './chat.service';
import { ChatMapper } from './mappers/chat.mapper';

describe('ChatService', () => {
  const conversationRepository = {
    find: jest.fn<Repository<ChatConversation>['find']>(),
    findOne: jest.fn<Repository<ChatConversation>['findOne']>(),
    save: jest.fn<Repository<ChatConversation>['save']>(),
  };
  const messageRepository = {
    find: jest.fn<Repository<ChatMessage>['find']>(),
    save: jest.fn<Repository<ChatMessage>['save']>(),
  };
  const fanRepository = {
    findOneBy: jest.fn<Repository<Fan>['findOneBy']>(),
  };
  const playerRepository = {
    findOneBy: jest.fn<Repository<Player>['findOneBy']>(),
  };
  const recipientDirectory = {
    findByEmail: jest.fn<ChatRecipientDirectory['findByEmail']>(),
    findNamesByUserIds:
      jest.fn<ChatRecipientDirectory['findNamesByUserIds']>(),
  };

  const service = new ChatService(
    conversationRepository as unknown as Repository<ChatConversation>,
    messageRepository as unknown as Repository<ChatMessage>,
    fanRepository as unknown as Repository<Fan>,
    playerRepository as unknown as Repository<Player>,
    recipientDirectory as unknown as ChatRecipientDirectory,
    new ChatMapper(),
  );
  const activeFan = Object.assign(new Fan(), {
    userId: '17',
    isActive: true,
  });
  const activePlayer = Object.assign(new Player(), {
    playerId: 3,
    userId: '4',
    active: true,
  });

  beforeEach(() => jest.resetAllMocks());

  it('lists conversations with the other participant display name', async () => {
    const conversation = Object.assign(new ChatConversation(), {
      conversationId: 8,
      participantAUserId: '4',
      participantBUserId: '17',
      createdAt: new Date('2026-12-06T20:00:00.000Z'),
    });
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    conversationRepository.find.mockResolvedValue([conversation]);
    recipientDirectory.findNamesByUserIds.mockResolvedValue(
      new Map([['4', 'Player Name']]),
    );

    await expect(service.findConversations(17)).resolves.toMatchObject([
      {
        conversationId: 8,
        otherUserId: '4',
        otherUserName: 'Player Name',
      },
    ]);
    expect(recipientDirectory.findNamesByUserIds).toHaveBeenCalledWith(['4']);
  });

  it('creates a canonical conversation after resolving an eligible email', async () => {
    const now = new Date('2026-12-06T20:00:00.000Z');
    const savedConversation = Object.assign(new ChatConversation(), {
      conversationId: 8,
      participantAUserId: '4',
      participantBUserId: '17',
      createdAt: now,
    });
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(activePlayer);
    recipientDirectory.findByEmail.mockResolvedValue({
      userId: 4,
      profileType: 'PLAYER',
      name: 'Player Name',
    });
    conversationRepository.findOne.mockResolvedValue(null);
    conversationRepository.save.mockResolvedValue(savedConversation);

    await expect(
      service.startConversation(17, {
        recipientEmail: '  PLAYER@EXAMPLE.COM ',
      }),
    ).resolves.toEqual({
      conversationId: 8,
      otherUserId: '4',
      otherUserName: 'Player Name',
      createdAt: now,
    });

    expect(recipientDirectory.findByEmail).toHaveBeenCalledWith(
      'player@example.com',
    );
    expect(conversationRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        participantAUserId: '4',
        participantBUserId: '17',
      }),
    );
  });

  it('reuses an existing conversation for the same two users', async () => {
    const existing = Object.assign(new ChatConversation(), {
      conversationId: 9,
      participantAUserId: '4',
      participantBUserId: '17',
      createdAt: new Date('2026-12-06T20:00:00.000Z'),
    });
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(activePlayer);
    recipientDirectory.findByEmail.mockResolvedValue({
      userId: 4,
      profileType: 'PLAYER',
      name: 'Player Name',
    });
    conversationRepository.findOne.mockResolvedValue(existing);

    await expect(
      service.startConversation(17, { recipientEmail: 'player@example.com' }),
    ).resolves.toMatchObject({ conversationId: 9, otherUserId: '4' });
    expect(conversationRepository.save).not.toHaveBeenCalled();
  });

  it('rejects starting a conversation with the authenticated user', async () => {
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    recipientDirectory.findByEmail.mockResolvedValue({
      userId: 17,
      profileType: 'FAN',
      name: 'Fan Name',
    });

    await expect(
      service.startConversation(17, { recipientEmail: 'self@example.com' }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(conversationRepository.save).not.toHaveBeenCalled();
  });

  it('does not disclose or return history to a nonparticipant', async () => {
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    conversationRepository.findOne.mockResolvedValue(null);

    await expect(
      service.findMessages(17, 8, { limit: 50 }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.NOT_FOUND });
    expect(messageRepository.find).not.toHaveBeenCalled();
  });

  it('returns message pages in chronological order with an older-page cursor', async () => {
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    conversationRepository.findOne.mockResolvedValue(
      Object.assign(new ChatConversation(), {
        conversationId: 8,
        participantAUserId: '4',
        participantBUserId: '17',
      }),
    );
    messageRepository.find.mockResolvedValue([
      Object.assign(new ChatMessage(), {
        messageId: 3,
        conversationId: 8,
        senderUserId: '4',
        content: 'third',
        sentAt: new Date('2026-12-06T20:00:03.000Z'),
      }),
      Object.assign(new ChatMessage(), {
        messageId: 2,
        conversationId: 8,
        senderUserId: '17',
        content: 'second',
        sentAt: new Date('2026-12-06T20:00:02.000Z'),
      }),
      Object.assign(new ChatMessage(), {
        messageId: 1,
        conversationId: 8,
        senderUserId: '4',
        content: 'first',
        sentAt: new Date('2026-12-06T20:00:01.000Z'),
      }),
    ]);

    await expect(
      service.findMessages(17, 8, { limit: 2 }),
    ).resolves.toMatchObject({
      items: [
        { messageId: 2, content: 'second' },
        { messageId: 3, content: 'third' },
      ],
      nextBeforeMessageId: 2,
    });
  });

  it('persists trimmed message content with the authenticated sender ID', async () => {
    const conversation = Object.assign(new ChatConversation(), {
      conversationId: 8,
      participantAUserId: '4',
      participantBUserId: '17',
    });
    const savedMessage = Object.assign(new ChatMessage(), {
      messageId: 12,
      conversationId: 8,
      senderUserId: '17',
      content: 'hello',
      sentAt: new Date('2026-12-06T20:00:00.000Z'),
    });
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    conversationRepository.findOne.mockResolvedValue(conversation);
    messageRepository.save.mockResolvedValue(savedMessage);

    await expect(
      service.sendMessage(17, { conversationId: 8, content: '  hello  ' }),
    ).resolves.toMatchObject({
      message: { messageId: 12, senderUserId: '17', content: 'hello' },
      participantUserIds: ['4', '17'],
    });
    expect(messageRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ senderUserId: '17', content: 'hello' }),
    );
  });

  it('rejects whitespace-only messages before persistence', async () => {
    fanRepository.findOneBy.mockResolvedValueOnce(activeFan);
    playerRepository.findOneBy.mockResolvedValueOnce(null);
    conversationRepository.findOne.mockResolvedValue(
      Object.assign(new ChatConversation(), {
        conversationId: 8,
        participantAUserId: '4',
        participantBUserId: '17',
      }),
    );

    await expect(
      service.sendMessage(17, { conversationId: 8, content: '   ' }),
    ).rejects.toMatchObject({ code: ApplicationErrorCode.INVALID_INPUT });
    expect(messageRepository.save).not.toHaveBeenCalled();
  });
});
