// ChatGateway unit tests with a fake socket and a fake Socket.IO server.
import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatGateway, isAllowedOrigin } from '../src/chat/chat.gateway';
import { ChatService } from '../src/chat/chat.service';

const doc = (data: Record<string, unknown>) => ({ ...data, toJSON: () => data });

function fakeSocket(user?: Record<string, unknown>, token?: string) {
  return {
    id: 'socket-1',
    handshake: { auth: token === undefined ? {} : { token } },
    data: user ? { user } : ({} as Record<string, unknown>),
    rooms: new Set<string>(),
    join: jest.fn(async function (this: any, room: string) {
      this.rooms.add(room);
    }),
    leave: jest.fn(async () => undefined),
    emit: jest.fn(),
    disconnect: jest.fn(),
    to: jest.fn(),
  };
}

function fakeServer() {
  const emits: { room: string; event: string; payload: unknown }[] = [];
  return {
    emits,
    to: jest.fn((room: string) => ({ emit: (event: string, payload: unknown) => emits.push({ room, event, payload }) })),
  };
}

const customer = { sub: 'cust-1', name: 'Test User', role: 'customer' };
const admin = { sub: 'admin-1', name: 'Support Admin', role: 'admin' };
const CONV = '6660aa11bb22cc33dd44ee55';

describe('ChatGateway', () => {
  let gateway: ChatGateway;
  let chat: Record<string, jest.Mock>;
  let jwt: { verify: jest.Mock };
  let server: ReturnType<typeof fakeServer>;

  beforeEach(() => {
    chat = {
      getOne: jest.fn(),
      getMessages: jest.fn().mockResolvedValue([]),
      saveMessage: jest.fn(),
      assignAgent: jest.fn(),
      close: jest.fn(),
    };
    jwt = { verify: jest.fn() };
    gateway = new ChatGateway(jwt as unknown as JwtService, chat as unknown as ChatService);
    server = fakeServer();
    gateway.server = server as any;
  });

  describe('handleConnection (socket authentication)', () => {
    it('rejects a connection WITHOUT a token', () => {
      const socket = fakeSocket(undefined, undefined);
      gateway.handleConnection(socket as any);
      expect(socket.emit).toHaveBeenCalledWith('exception', { status: 'error', message: 'Unauthorized' });
      expect(socket.disconnect).toHaveBeenCalledWith(true);
    });

    it('rejects an INVALID token', () => {
      jwt.verify.mockImplementation(() => {
        throw new Error('invalid signature');
      });
      const socket = fakeSocket(undefined, 'bad.token');
      gateway.handleConnection(socket as any);
      expect(socket.disconnect).toHaveBeenCalled();
      expect(socket.data.user).toBeUndefined();
    });

    it('stores the user; admins join the "agents" room', () => {
      jwt.verify.mockReturnValue({ ...admin, email: 'a@x.com' });
      const socket = fakeSocket(undefined, 'good.token');
      gateway.handleConnection(socket as any);
      expect(socket.data.user).toEqual(admin);
      expect(socket.join).toHaveBeenCalledWith('agents');
      expect(socket.disconnect).not.toHaveBeenCalled();
    });

    it('customers do not join "agents"', () => {
      jwt.verify.mockReturnValue(customer);
      const socket = fakeSocket(undefined, 'good.token');
      gateway.handleConnection(socket as any);
      expect(socket.join).not.toHaveBeenCalled();
    });
  });

  describe('join_conversation', () => {
    it('joins room conv:<id> and acks the history', async () => {
      chat.getOne.mockResolvedValue(doc({ id: CONV, status: 'OPEN' }));
      chat.getMessages.mockResolvedValue([doc({ id: 'm1', text: 'hi' })]);
      const socket = fakeSocket(customer);
      const ack = await gateway.joinConversation(socket as any, { conversationId: CONV });
      expect(ack).toEqual({ ok: true, conversation: { id: CONV, status: 'OPEN' }, messages: [{ id: 'm1', text: 'hi' }] });
      expect(socket.rooms.has(`conv:${CONV}`)).toBe(true);
    });

    it("a customer cannot join another customer's conversation", async () => {
      chat.getOne.mockRejectedValue(new ForbiddenException('Forbidden'));
      const socket = fakeSocket({ sub: 'cust-2', name: 'Eve', role: 'customer' });
      const ack = await gateway.joinConversation(socket as any, { conversationId: CONV });
      expect(ack).toEqual({ ok: false, error: 'Forbidden' });
      expect(socket.join).not.toHaveBeenCalled();
    });
  });

  describe('send_message', () => {
    it('persists the message BEFORE broadcasting it to the room (and agents)', async () => {
      const order: string[] = [];
      const message = doc({ id: 'm1', conversationId: CONV, senderRole: 'customer', text: 'hello' });
      (message as any).senderRole = 'customer';
      chat.saveMessage.mockImplementation(async () => {
        order.push('saved');
        return { message };
      });
      server.to.mockImplementation((room: string) => ({
        emit: (event: string) => order.push(`emit ${event} → ${room}`),
      }));

      const ack = await gateway.sendMessage(fakeSocket(customer) as any, { conversationId: CONV, text: 'hello' });

      expect(ack).toMatchObject({ ok: true, message: { id: 'm1' } });
      expect(order).toEqual(['saved', `emit message_received → conv:${CONV}`, 'emit new_customer_message → agents']);
    });

    it('a closed conversation rejects the message and nothing is broadcast', async () => {
      chat.saveMessage.mockRejectedValue(new Error('Conversation is closed'));
      const ack = await gateway.sendMessage(fakeSocket(customer) as any, { conversationId: CONV, text: 'hello' });
      expect(ack).toEqual({ ok: false, error: 'Conversation is closed' });
      expect(server.emits).toHaveLength(0);
    });
  });

  describe('typing', () => {
    it('relays to the others in the room', () => {
      const socket = fakeSocket(customer);
      socket.rooms.add(`conv:${CONV}`);
      const emit = jest.fn();
      socket.to.mockReturnValue({ emit });
      expect(gateway.typing(socket as any, { conversationId: CONV, isTyping: true })).toEqual({ ok: true });
      expect(socket.to).toHaveBeenCalledWith(`conv:${CONV}`);
      expect(emit).toHaveBeenCalledWith('user_typing', { conversationId: CONV, userId: 'cust-1', name: 'Test User', isTyping: true });
    });

    it('refuses sockets that did not join the conversation', () => {
      const socket = fakeSocket(customer);
      expect(gateway.typing(socket as any, { conversationId: CONV, isTyping: true })).toMatchObject({ ok: false });
      expect(socket.to).not.toHaveBeenCalled();
    });
  });

  describe('agent_join', () => {
    it('a customer gets {ok:false, error:"Forbidden"}', async () => {
      const ack = await gateway.agentJoin(fakeSocket(customer) as any, { conversationId: CONV });
      expect(ack).toEqual({ ok: false, error: 'Forbidden' });
      expect(chat.assignAgent).not.toHaveBeenCalled();
    });

    it('an admin is assigned and the room receives agent_joined', async () => {
      chat.assignAgent.mockResolvedValue(
        doc({ _id: CONV, agentId: 'admin-1', agentName: 'Support Admin', status: 'ASSIGNED' }),
      );
      // doc() spreads data onto the object, so _id / agentId / agentName are readable.
      const ack = await gateway.agentJoin(fakeSocket(admin) as any, { conversationId: CONV });
      expect(ack).toMatchObject({ ok: true });
      expect(server.emits).toContainEqual({
        room: `conv:${CONV}`,
        event: 'agent_joined',
        payload: { conversationId: CONV, agentId: 'admin-1', agentName: 'Support Admin' },
      });
    });
  });

  describe('close_conversation', () => {
    it('the room receives conversation_closed with who closed it', async () => {
      chat.close.mockResolvedValue(doc({ _id: CONV, customerId: 'cust-1', status: 'CLOSED' }));
      await gateway.closeConversation(fakeSocket(admin) as any, { conversationId: CONV });
      expect(server.emits).toContainEqual({
        room: `conv:${CONV}`,
        event: 'conversation_closed',
        payload: { conversationId: CONV, closedBy: 'agent' },
      });
    });
  });

  describe('isAllowedOrigin (CORS)', () => {
    const saved = process.env.CORS_ORIGIN;
    afterEach(() => {
      process.env.CORS_ORIGIN = saved;
    });

    it('allows the origins listed in CORS_ORIGIN', () => {
      process.env.CORS_ORIGIN = 'http://localhost:3000, https://shop.vercel.app';
      expect(isAllowedOrigin('https://shop.vercel.app')).toBe(true);
      expect(isAllowedOrigin('https://evil.example')).toBe(false);
      expect(isAllowedOrigin(undefined)).toBe(true);
    });
  });
});
