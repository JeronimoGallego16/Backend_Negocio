import { jest } from '@jest/globals';
import type { Namespace } from 'socket.io';
import { SecurityGuard } from '../common/guards/security.guard';
import { ChatMessageResponseDto } from './dto/chat-message-response.dto';
import { ChatService, ChatSendResult } from './chat.service';
import { ChatGateway } from './chat.gateway';

describe('ChatGateway', () => {
  const security = {
    validate: jest.fn<SecurityGuard['validate']>(),
  };
  const chatService = {
    assertCanChat: jest.fn<ChatService['assertCanChat']>(),
    sendMessage: jest.fn<ChatService['sendMessage']>(),
  };
  const namespace = {
    adapter: {
      rooms: new Map<string, Set<string>>([
        ['user:4', new Set(['recipient-socket'])],
      ]),
    },
    to: jest.fn().mockReturnThis(),
    emit: jest.fn(),
  };
  const gateway = new ChatGateway(
    security as unknown as SecurityGuard,
    chatService as unknown as ChatService,
  );
  Object.assign(gateway, { server: namespace as unknown as Namespace });

  beforeEach(() => {
    jest.clearAllMocks();
    namespace.adapter.rooms.clear();
    security.validate.mockResolvedValue(17);
    chatService.assertCanChat.mockResolvedValue(undefined);
  });

  it('broadcasts only the persisted message and reports recipient availability', async () => {
    namespace.adapter.rooms.set('user:4', new Set(['recipient-socket']));
    const message = Object.assign(new ChatMessageResponseDto(), {
      messageId: 10,
      conversationId: 8,
      senderUserId: '17',
      content: 'Hello',
      sentAt: new Date('2026-12-06T20:00:00.000Z'),
    });
    const result: ChatSendResult = {
      message,
      participantUserIds: ['4', '17'],
    };
    chatService.sendMessage.mockResolvedValue(result);
    const socket = {
      data: { userId: 17 },
      handshake: { auth: {}, headers: {} },
      disconnect: jest.fn(),
    };

    await expect(
      gateway.sendMessage(socket as Parameters<ChatGateway['sendMessage']>[0], {
        conversationId: 8,
        content: 'Hello',
      }),
    ).resolves.toEqual({ message, recipientOnline: true });

    expect(namespace.to).toHaveBeenNthCalledWith(1, 'user:17');
    expect(namespace.to).toHaveBeenNthCalledWith(2, 'user:4');
    expect(namespace.emit).toHaveBeenCalledWith('chat.message', message);
  });

  it('reports an offline recipient while still broadcasting the persisted message', async () => {
    const message = Object.assign(new ChatMessageResponseDto(), {
      messageId: 11,
      conversationId: 8,
      senderUserId: '17',
      content: 'Hello later',
      sentAt: new Date('2026-12-06T20:00:00.000Z'),
    });
    chatService.sendMessage.mockResolvedValue({
      message,
      participantUserIds: ['4', '17'],
    });
    const socket = {
      data: { userId: 17 },
      handshake: { auth: {}, headers: {} },
      disconnect: jest.fn(),
    };

    await expect(
      gateway.sendMessage(socket as Parameters<ChatGateway['sendMessage']>[0], {
        conversationId: 8,
        content: 'Hello later',
      }),
    ).resolves.toEqual({ message, recipientOnline: false });

    expect(namespace.emit).toHaveBeenCalledWith('chat.message', message);
  });
});
