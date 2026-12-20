import { BadGatewayException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { ChatService } from '../src/chat/chat.service';
import { NotificationClient } from '../src/chat/clients/notification.client';
import { OrderClient } from '../src/chat/clients/order.client';
import { ConversationStatus } from '../src/chat/constants/chat.constants';
import { Conversation } from '../src/chat/schemas/conversation.schema';
import { Message } from '../src/chat/schemas/message.schema';
import { Topic } from '../src/chat/schemas/topic.schema';

const query = <T>(result: T) => {
  const q: any = { exec: jest.fn().mockResolvedValue(result) };
  q.sort = jest.fn(() => q);
  q.skip = jest.fn(() => q);
  q.limit = jest.fn(() => q);
  return q;
};

const customer = { sub: 'cust-1', name: 'Test User', role: 'customer' as const };
const otherCustomer = { sub: 'cust-2', name: 'Someone Else', role: 'customer' as const };
const admin = { sub: 'admin-1', name: 'Support Admin', role: 'admin' as const };

function conversationDoc(overrides: Record<string, unknown> = {}) {
  const doc: any = {
    _id: new Types.ObjectId(),
    customerId: 'cust-1',
    customerName: 'Test User',
    topicCode: 'SHIPPING',
    subject: 'Where is my parcel?',
    status: ConversationStatus.OPEN,
    lastMessageAt: new Date(),
    ...overrides,
  };
  doc.save = jest.fn().mockImplementation(async () => doc);
  return doc;
}

describe('ChatService', () => {
  let service: ChatService;
  let conversations: Record<string, jest.Mock>;
  let messages: Record<string, jest.Mock>;
  let orderClient: { getOrder: jest.Mock };
  let notifications: { notify: jest.Mock };

  beforeEach(async () => {
    conversations = { create: jest.fn(), find: jest.fn(), findById: jest.fn(), countDocuments: jest.fn() };
    messages = {
      create: jest.fn().mockImplementation(async (data) => ({ _id: new Types.ObjectId(), createdAt: new Date(), ...data })),
      find: jest.fn(),
    };
    orderClient = { getOrder: jest.fn() };
    notifications = { notify: jest.fn().mockResolvedValue(undefined) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChatService,
        { provide: getModelToken(Conversation.name), useValue: conversations },
        { provide: getModelToken(Message.name), useValue: messages },
        { provide: getModelToken(Topic.name), useValue: { find: jest.fn(), bulkWrite: jest.fn() } },
        { provide: OrderClient, useValue: orderClient },
        { provide: NotificationClient, useValue: notifications },
      ],
    }).compile();
    service = moduleRef.get(ChatService);
  });

  describe('assertCanAccess', () => {
    const conv = conversationDoc();
    it('allows the owner', () => expect(() => service.assertCanAccess(customer, conv)).not.toThrow());
    it('allows any admin', () => expect(() => service.assertCanAccess(admin, conv)).not.toThrow());
    it('forbids another customer', () => expect(() => service.assertCanAccess(otherCustomer, conv)).toThrow(ForbiddenException));
  });

  describe('createConversation', () => {
    const dto = { topicCode: 'SHIPPING', subject: 'Where is my parcel?', firstMessage: 'Hello' };

    beforeEach(() => {
      conversations.create.mockImplementation(async (data) => conversationDoc(data));
    });

    it('creates an OPEN conversation and saves the first message as the customer', async () => {
      const conv = await service.createConversation(customer, dto);
      expect(conv).toMatchObject({ status: 'OPEN', customerId: 'cust-1', customerName: 'Test User' });
      expect(messages.create).toHaveBeenCalledWith(
        expect.objectContaining({ conversationId: String(conv._id), senderRole: 'customer', text: 'Hello' }),
      );
      expect(orderClient.getOrder).not.toHaveBeenCalled();
    });

    it('stores an order snapshot when the order belongs to the customer (C8)', async () => {
      orderClient.getOrder.mockResolvedValue({ id: 'o1', userId: 'cust-1', status: 'SHIPPED', total: 619.98, items: [] });
      const conv = await service.createConversation(customer, { ...dto, orderId: '6660aa11bb22cc33dd44ee55' });
      expect(conv.order).toEqual({ orderId: 'o1', status: 'SHIPPED', total: 619.98 });
    });

    it("403 when the order is someone else's", async () => {
      orderClient.getOrder.mockResolvedValue({ id: 'o1', userId: 'cust-2', status: 'PAID', total: 10 });
      await expect(service.createConversation(customer, { ...dto, orderId: '6660aa11bb22cc33dd44ee55' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(conversations.create).not.toHaveBeenCalled();
    });

    it('passes on 404 / 502 from order-service', async () => {
      orderClient.getOrder.mockRejectedValueOnce(new NotFoundException('Order not found'));
      await expect(service.createConversation(customer, { ...dto, orderId: '000000000000000000000000' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      orderClient.getOrder.mockRejectedValueOnce(new BadGatewayException('Order service unavailable'));
      await expect(service.createConversation(customer, { ...dto, orderId: '6660aa11bb22cc33dd44ee55' })).rejects.toBeInstanceOf(
        BadGatewayException,
      );
    });
  });

  describe('listFor', () => {
    beforeEach(() => {
      conversations.find.mockReturnValue(query([]));
      conversations.countDocuments.mockReturnValue(query(0));
    });

    it('a customer only sees their own conversations', async () => {
      await service.listFor(customer, { page: 1, limit: 20 });
      expect(conversations.find).toHaveBeenCalledWith({ customerId: 'cust-1' });
    });

    it('an admin sees all (optionally by status)', async () => {
      await service.listFor(admin, { status: ConversationStatus.OPEN, page: 1, limit: 20 });
      expect(conversations.find).toHaveBeenCalledWith({ status: 'OPEN' });
    });
  });

  describe('getOne / getMessages', () => {
    it('404 for an unknown or invalid id', async () => {
      conversations.findById.mockReturnValue(query(null));
      await expect(service.getOne(customer, '000000000000000000000000')).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.getOne(customer, 'not-an-id')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('a customer cannot read another customer\'s conversation', async () => {
      conversations.findById.mockReturnValue(query(conversationDoc()));
      await expect(service.getMessages(otherCustomer, '6660aa11bb22cc33dd44ee55')).rejects.toBeInstanceOf(ForbiddenException);
      expect(messages.find).not.toHaveBeenCalled();
    });

    it('returns the newest messages in ascending order, with "before" pagination', async () => {
      const conv = conversationDoc();
      conversations.findById.mockReturnValue(query(conv));
      const q = query([{ text: 'third' }, { text: 'second' }]); // DB returns newest first
      messages.find.mockReturnValue(q);

      const result = await service.getMessages(customer, String(conv._id), { before: '2026-12-21T10:00:00.000Z', limit: 2 });

      expect(messages.find).toHaveBeenCalledWith({
        conversationId: String(conv._id),
        createdAt: { $lt: new Date('2026-12-21T10:00:00.000Z') },
      });
      expect(q.sort).toHaveBeenCalledWith({ createdAt: -1 });
      expect(q.limit).toHaveBeenCalledWith(2);
      expect(result.map((m) => m.text)).toEqual(['second', 'third']);
    });
  });

  describe('saveMessage', () => {
    it('a customer message is saved with role customer and updates lastMessageAt; no notification', async () => {
      const conv = conversationDoc();
      conversations.findById.mockReturnValue(query(conv));
      const { message } = await service.saveMessage(customer, String(conv._id), 'hi');
      expect(message).toMatchObject({ senderRole: 'customer', text: 'hi', senderName: 'Test User' });
      expect(conv.save).toHaveBeenCalled();
      expect(notifications.notify).not.toHaveBeenCalled();
    });

    it('an agent reply notifies the customer (SUPPORT_REPLY, C12)', async () => {
      const conv = conversationDoc({ status: ConversationStatus.ASSIGNED });
      conversations.findById.mockReturnValue(query(conv));
      const { message } = await service.saveMessage(admin, String(conv._id), 'We are on it');
      expect(message.senderRole).toBe('agent');
      expect(notifications.notify).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'SUPPORT_REPLY', userId: 'cust-1', link: `/support/chat?c=${conv._id}` }),
      );
    });

    it('a notification failure does not fail the message', async () => {
      const conv = conversationDoc();
      conversations.findById.mockReturnValue(query(conv));
      notifications.notify.mockRejectedValue(new Error('down'));
      await expect(service.saveMessage(admin, String(conv._id), 'reply')).resolves.toBeDefined();
    });

    it('a CLOSED conversation rejects messages', async () => {
      conversations.findById.mockReturnValue(query(conversationDoc({ status: ConversationStatus.CLOSED })));
      await expect(service.saveMessage(customer, '6660aa11bb22cc33dd44ee55', 'hi')).rejects.toThrow('Conversation is closed');
      expect(messages.create).not.toHaveBeenCalled();
    });

    it("another customer cannot write in someone else's conversation", async () => {
      conversations.findById.mockReturnValue(query(conversationDoc()));
      await expect(service.saveMessage(otherCustomer, '6660aa11bb22cc33dd44ee55', 'hi')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });
  });

  describe('assignAgent / close', () => {
    it('an admin is assigned: status ASSIGNED with agent name', async () => {
      const conv = conversationDoc();
      conversations.findById.mockReturnValue(query(conv));
      const result = await service.assignAgent(admin, String(conv._id));
      expect(result).toMatchObject({ status: 'ASSIGNED', agentId: 'admin-1', agentName: 'Support Admin' });
    });

    it('a customer cannot be assigned as agent', async () => {
      await expect(service.assignAgent(customer, '6660aa11bb22cc33dd44ee55')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('a closed conversation cannot be assigned', async () => {
      conversations.findById.mockReturnValue(query(conversationDoc({ status: ConversationStatus.CLOSED })));
      await expect(service.assignAgent(admin, '6660aa11bb22cc33dd44ee55')).rejects.toBeInstanceOf(ConflictException);
    });

    it('close sets CLOSED; closing again changes nothing', async () => {
      const conv = conversationDoc();
      conversations.findById.mockReturnValue(query(conv));
      await service.close(customer, String(conv._id));
      expect(conv.status).toBe('CLOSED');
      conv.save.mockClear();
      await service.close(customer, String(conv._id));
      expect(conv.save).not.toHaveBeenCalled();
    });
  });
});
