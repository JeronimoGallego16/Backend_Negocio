import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityGuard } from '../common/guards/security.guard';
import { Fan } from '../fans/entities/fan.entity';
import { Player } from '../players/entities/player.entity';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatRecipientDirectory } from './chat-recipient-directory.service';
import { ChatService } from './chat.service';
import { ChatConversation } from './entities/chat-conversation.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatMapper } from './mappers/chat.mapper';

/**
 * Registers chat persistence, HTTP routes, and Socket.IO handlers.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ChatConversation, ChatMessage, Fan, Player]),
  ],
  controllers: [ChatController],
  providers: [
    ChatService,
    ChatMapper,
    ChatRecipientDirectory,
    ChatGateway,
    SecurityGuard,
  ],
  exports: [ChatService],
})
export class ChatModule {}
