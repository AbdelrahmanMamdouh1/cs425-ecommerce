import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { NotificationClient } from './clients/notification.client';
import { OrderClient } from './clients/order.client';
import { ConversationStatus, DEFAULT_TOPICS, SenderRole } from './constants/chat.constants';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { ListConversationsQueryDto, MessagesQueryDto } from './dto/messages-query.dto';
import { Conversation, ConversationDocument } from './schemas/conversation.schema';
import { Message, MessageDocument } from './schemas/message.schema';
import { Topic } from './schemas/topic.schema';

/** The user fields chat needs (same shape from REST request.user and from socket.data.user). */
export type ChatUser = Pick<JwtPayload, 'sub' | 'name' | 'role'>;

/**
 * All chat business rules live here. Both entry points use this class:
 *   - ChatController (REST, HTTP requests)
 *   - ChatGateway   (WebSocket events)
 * so the rules (access, closed conversations, persistence) are written ONCE.
 */
@Injectable()
export class ChatService implements OnModuleInit {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    @InjectModel(Conversation.name) private readonly conversations: Model<Conversation>,
    @InjectModel(Message.name) private readonly messages: Model<Message>,
    @InjectModel(Topic.name) private readonly topics: Model<Topic>,
    private readonly orderClient: OrderClient,
    private readonly notifications: NotificationClient,
  ) {}

  /** Seed the 5 help topics (upsert by code → restarting never duplicates them). */
  async onModuleInit(): Promise<void> {
    try {
      await this.topics.bulkWrite(
        DEFAULT_TOPICS.map((t) => ({ updateOne: { filter: { code: t.code }, update: { $set: t }, upsert: true } })),
      );
      this.logger.log(`Seeded ${DEFAULT_TOPICS.length} help topics`);
    } catch (error) {
      this.logger.error(`Seeding topics failed: ${(error as Error).message}`);
    }
  }

  async listTopics() {
    const topics = await this.topics.find().exec();
    // Keep the seeded order (ORDER_ISSUE, PAYMENT, SHIPPING, RETURNS, OTHER).
    const order = DEFAULT_TOPICS.map((t) => t.code);
    return topics
      .map(({ code, title, description }) => ({ code, title, description }))
      .sort((a, b) => order.indexOf(a.code) - order.indexOf(b.code));
  }

  /** The owner of the conversation or any admin; nobody else. Used by REST AND WebSocket. */
  assertCanAccess(user: ChatUser, conversation: Conversation): void {
    if (user.role === 'admin') return;
    if (conversation.customerId !== user.sub) {
      throw new ForbiddenException('Forbidden');
    }
  }

  /** Opens a conversation and saves the first message. */
  async createConversation(user: ChatUser, dto: CreateConversationDto): Promise<ConversationDocument> {
    let order: Conversation['order'];
    if (dto.orderId) {
      const o = await this.orderClient.getOrder(dto.orderId); // C8: 404 / 502 are thrown by the client
      if (o.userId !== user.sub) throw new ForbiddenException('This order does not belong to you');
      order = { orderId: o.id, status: o.status, total: o.total }; // snapshot, not a live link
    }

    const now = new Date();
    const conversation = await this.conversations.create({
      customerId: user.sub,
      customerName: user.name,
      topicCode: dto.topicCode,
      subject: dto.subject,
      order,
      status: ConversationStatus.OPEN,
      lastMessageAt: now,
    });
    await this.messages.create({
      conversationId: String(conversation._id),
      senderId: user.sub,
      senderName: user.name,
      senderRole: 'customer',
      text: dto.firstMessage,
    });
    return conversation;
  }

  /** Customer: only their own conversations. Admin: all. Newest activity first. */
  async listFor(user: ChatUser, query: ListConversationsQueryDto) {
    const filter: Record<string, unknown> = {};
    if (user.role !== 'admin') filter.customerId = user.sub;
    if (query.status) filter.status = query.status;
    const { page = 1, limit = 20 } = query;

    const [items, total] = await Promise.all([
      this.conversations.find(filter).sort({ lastMessageAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.conversations.countDocuments(filter).exec(),
    ]);
    return { items, total, page, limit };
  }

  /** One conversation, after the access check. */
  async getOne(user: ChatUser, id: string): Promise<ConversationDocument> {
    const conversation = isValidObjectId(id) ? await this.conversations.findById(id).exec() : null;
    if (!conversation) throw new NotFoundException('Conversation not found');
    this.assertCanAccess(user, conversation);
    return conversation;
  }

  /**
   * History, paginated backwards: the newest `limit` messages (older than `before`, if given),
   * returned oldest → newest so the UI can show them top to bottom.
   */
  async getMessages(user: ChatUser, id: string, query: Partial<MessagesQueryDto> = {}): Promise<MessageDocument[]> {
    await this.getOne(user, id);
    const filter: Record<string, unknown> = { conversationId: id };
    if (query.before) filter.createdAt = { $lt: new Date(query.before) };

    const newestFirst = await this.messages
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(query.limit ?? 50)
      .exec();
    return newestFirst.reverse();
  }

  /**
   * Saves a message (text is already sanitized by SanitizeMessagePipe).
   * Saved to MongoDB BEFORE the gateway broadcasts it: the database is the source of truth.
   */
  async saveMessage(
    user: ChatUser,
    conversationId: string,
    text: string,
  ): Promise<{ message: MessageDocument; conversation: ConversationDocument }> {
    const conversation = await this.getOne(user, conversationId);
    if (conversation.status === ConversationStatus.CLOSED) {
      throw new ConflictException('Conversation is closed');
    }

    // The conversation's own customer writes as "customer"; anyone else (an admin) as "agent".
    const senderRole: SenderRole = conversation.customerId === user.sub ? 'customer' : 'agent';
    const message = await this.messages.create({
      conversationId,
      senderId: user.sub,
      senderName: user.name,
      senderRole,
      text,
    });
    conversation.lastMessageAt = message.createdAt ?? new Date();
    await conversation.save();

    if (senderRole === 'agent') {
      // C12 — fire-and-forget (not awaited): the customer's bell shows it even if they left the chat page.
      this.notifications
        .notify({
          audience: 'user',
          userId: conversation.customerId,
          type: 'SUPPORT_REPLY',
          title: 'Support replied',
          message: `${user.name}: ${text.length > 120 ? `${text.slice(0, 117)}...` : text}`,
          link: `/support/chat?c=${conversationId}`,
        })
        .catch(() => undefined); // never let a notification problem crash the process
    }
    return { message, conversation };
  }

  /** An agent (admin) takes the conversation: status ASSIGNED. */
  async assignAgent(admin: ChatUser, id: string): Promise<ConversationDocument> {
    if (admin.role !== 'admin') throw new ForbiddenException('Forbidden');
    const conversation = await this.getOne(admin, id);
    if (conversation.status === ConversationStatus.CLOSED) {
      throw new ConflictException('Conversation is closed');
    }
    conversation.agentId = admin.sub;
    conversation.agentName = admin.name;
    conversation.status = ConversationStatus.ASSIGNED;
    return conversation.save();
  }

  /** The customer or an admin closes it. Closing twice is harmless (returns it unchanged). */
  async close(user: ChatUser, id: string): Promise<ConversationDocument> {
    const conversation = await this.getOne(user, id);
    if (conversation.status === ConversationStatus.CLOSED) return conversation;
    conversation.status = ConversationStatus.CLOSED;
    return conversation.save();
  }
}
