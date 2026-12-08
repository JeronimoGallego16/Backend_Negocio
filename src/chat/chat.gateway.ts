import {
  ForbiddenException,
  HttpException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { ApplicationError } from '../common/errors/application-error';
import { SecurityGuard } from '../common/guards/security.guard';
import { ChatService, type ChatSendResult } from './chat.service';
import { ChatMessageResponseDto } from './dto/chat-message-response.dto';
import { SendChatMessageDto } from './dto/send-chat-message.dto';

/**
 * Socket.IO client whose user ID has been verified by the security service.
 */
interface AuthenticatedChatSocket extends Socket {
  data: Socket['data'] & { userId: number };
}

/**
 * Authenticates chat sockets and delivers persisted messages in real time.
 */
@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200',
    credentials: true,
  },
})
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: () => new WsException('Invalid chat event payload'),
  }),
)
export class ChatGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  private server!: Namespace;
  private readonly logger = new Logger(ChatGateway.name);

  /**
   * Creates the chat gateway.
   *
   * @param security - Existing security-service permission validator.
   * @param chatService - Chat access and message persistence logic.
   */
  constructor(
    private readonly security: SecurityGuard,
    private readonly chatService: ChatService,
  ) {}

  /**
   * Installs Socket.IO authentication middleware before client connections.
   *
   * @param server - Chat Socket.IO namespace.
   * @returns Nothing.
   */
  afterInit(server: Namespace): void {
    server.use((socket, next) => {
      void this.authenticate(socket)
        .then(() => next())
        .catch((error: unknown) => {
          if (error instanceof ServiceUnavailableException) {
            this.logger.error('Chat authorization service is unavailable');
            next(new Error('Chat authorization service is unavailable'));
            return;
          }
          if (
            error instanceof UnauthorizedException ||
            error instanceof ForbiddenException
          ) {
            this.logger.warn(`Unauthorized chat socket connection rejected: ${error.message}`);
            next(new Error('Unauthorized chat connection'));
            return;
          }
          this.logger.error('Unexpected chat socket authentication failure');
          next(new Error('Unable to authenticate chat connection'));
        });
    });
  }

  /**
   * Authenticates the socket and joins its server-derived user room.
   *
   * @param socket - Connected chat socket.
   * @returns A promise that resolves after joining the user room.
   */
  async handleConnection(socket: AuthenticatedChatSocket): Promise<void> {
    await socket.join(this.userRoom(socket.data.userId));
  }

  /**
   * Persists and broadcasts a message to both conversation participants.
   *
   * @param socket - Authenticated sender socket.
   * @param dto - Conversation ID and text content.
   * @returns Acknowledgement containing the persisted message and recipient availability.
   * @throws WsException When the conversation participants cannot be resolved.
   */
  @SubscribeMessage('chat.send')
  async sendMessage(
    @ConnectedSocket() socket: AuthenticatedChatSocket,
    @MessageBody() dto: SendChatMessageDto,
  ): Promise<{
    message: ChatMessageResponseDto;
    recipientOnline: boolean;
  }> {
    const senderUserId = await this.validateConnectedSocket(socket);
    let result: ChatSendResult;
    try {
      result = await this.chatService.sendMessage(senderUserId, dto);
    } catch (error: unknown) {
      if (error instanceof ApplicationError) {
        throw new WsException({
          code: error.code,
          message: error.message,
        });
      }
      if (error instanceof HttpException) {
        throw new WsException(error.message);
      }
      throw error;
    }
    const senderId = String(senderUserId);
    const recipientId = result.participantUserIds.find(
      (participantId) => participantId !== senderId,
    );
    if (!recipientId) {
      throw new WsException('Conversation is unavailable');
    }

    const recipientRoom = this.userRoom(recipientId);
    const recipientOnline = Boolean(
      this.server.adapter.rooms.get(recipientRoom)?.size,
    );
    this.server
      .to(this.userRoom(senderId))
      .to(recipientRoom)
      .emit('chat.message', result.message);

    return { message: result.message, recipientOnline };
  }

  /**
   * Validates origin, token, permissions, and active local chat profile.
   *
   * @param socket - Socket attempting to connect.
   * @returns A promise that resolves after attaching the authenticated account ID.
   */
  private async authenticate(socket: Socket): Promise<void> {
    const origin = socket.handshake.headers.origin;
    const allowedOrigin =
      process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200';
    if (origin && origin !== allowedOrigin) {
      throw new UnauthorizedException('Socket origin is not allowed');
    }

    const userId = await this.validateSecurityIdentity(socket);
    await this.chatService.assertCanChat(userId);
    socket.data.userId = userId;
  }

  /**
   * Revalidates chat permission for an active socket before message delivery.
   *
   * @param socket - Connected chat socket.
   * @returns The verified account user ID.
   */
  private async validateConnectedSocket(
    socket: AuthenticatedChatSocket,
  ): Promise<number> {
    try {
      const userId = await this.validateSecurityIdentity(socket);
      if (userId !== socket.data.userId) {
        socket.disconnect(true);
        throw new WsException('Unauthorized chat connection');
      }
      await this.chatService.assertCanChat(userId);
      return userId;
    } catch (error: unknown) {
      if (error instanceof HttpException) {
        socket.disconnect(true);
        if (error.getStatus() >= 500) {
          throw new WsException('Chat authorization service is unavailable');
        }
        throw new WsException('Unauthorized chat connection');
      }
      throw error;
    }
  }

  /**
   * Resolves the authenticated user through the security permission endpoint.
   *
   * @param socket - Socket carrying the user's authentication credential.
   * @returns The verified security-service user ID.
   */
  private async validateSecurityIdentity(socket: Socket): Promise<number> {
    const token: unknown = socket.handshake.auth.token;
    if (
      token !== undefined &&
      (typeof token !== 'string' || token.length === 0)
    ) {
      throw new UnauthorizedException('Invalid socket token');
    }
    const headers = {
      ...socket.handshake.headers,
      ...(typeof token === 'string'
        ? { authorization: `Bearer ${token}` }
        : {}),
    };
    return this.security.validate({
      path: '/api/chats',
      method: 'GET',
      headers,
    });
  }

  /**
   * Builds a private room name from a verified user ID.
   *
   * @param userId - Authenticated account user ID.
   * @returns The Socket.IO room name.
   */
  private userRoom(userId: number | string): string {
    return `user:${userId}`;
  }
}
