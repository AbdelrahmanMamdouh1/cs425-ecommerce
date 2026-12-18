import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ChatController } from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { NotificationClient } from './clients/notification.client';
import { OrderClient } from './clients/order.client';
import { Conversation, ConversationSchema } from './schemas/conversation.schema';
import { Message, MessageSchema } from './schemas/message.schema';
import { Topic, TopicSchema } from './schemas/topic.schema';

// JwtModule (used by ChatGateway to verify socket tokens) is registered globally in app.module.ts.
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Conversation.name, schema: ConversationSchema },
      { name: Message.name, schema: MessageSchema },
      { name: Topic.name, schema: TopicSchema },
    ]),
    HttpModule.register({ timeout: 5000 }),
  ],
  controllers: [ChatController],
  providers: [ChatService, ChatGateway, OrderClient, NotificationClient],
})
export class ChatModule {}
