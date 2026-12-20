/**
 * REAL-TIME FEATURE — live support chat with WebSockets (Socket.IO).
 *
 * Why WebSockets: chat is two-way, low-latency and frequent. One WebSocket stays open
 * (full duplex), so every message is a small frame instead of a new HTTP request.
 * Socket.IO adds rooms, acknowledgements (acks) and automatic reconnection.
 * (SSE is one-way only; polling adds delay and many requests; webhooks are server-to-server.)
 *
 * Rooms:  "conv:<conversationId>" = everyone looking at one conversation
 *         "agents"                = every connected admin (the agent console)
 *
 * Event flow:
 *  1. Client connects: io(URL + '/support', { path: '/socket.io', auth: { token } }).
 *     handleConnection verifies the JWT → invalid: 'exception' + disconnect. Admins join "agents".
 *  2. Customer creates a conversation over REST → ChatController calls emitConversationCreated()
 *     → "agents" receive conversation_created.
 *  3. join_conversation → access check → join room "conv:<id>" → ack with the last 50 messages.
 *  4. agent_join (admin) → status ASSIGNED (saved) → room receives agent_joined.
 *  5. send_message → WsJwtGuard → ValidationPipe → SanitizeMessagePipe → SAVED in MongoDB
 *     → room receives message_received (+ "agents" get new_customer_message).
 *  6. typing is relayed to the others in the room; close_conversation → conversation_closed.
 */
import { Logger, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ChatService, ChatUser } from './chat.service';
import { AGENTS_ROOM, conversationRoom } from './constants/chat.constants';
import { JoinConversationDto, TypingDto } from './dto/join-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { SanitizeMessagePipe } from './pipes/sanitize-message.pipe';
import { ConversationDocument } from './schemas/conversation.schema';

/** Acknowledgement returned to the client's emit callback. */
type Ack<T = Record<string, unknown>> = ({ ok: true } & T) | { ok: false; error: string };

/**
 * CORS for the socket: CORS_ORIGIN is read when a browser connects (not when this file is loaded),
 * because the decorator below runs before ConfigModule has read .env.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // non-browser clients (tests, curl) send no Origin header
  const allowed = (process.env.CORS_ORIGIN ?? 'http://localhost:3000').split(',').map((o) => o.trim());
  return allowed.includes(origin);
}

/** Turns a thrown error into a failed ack: { ok: false, error: "Forbidden" }. */
function fail(error: unknown): { ok: false; error: string } {
  if (error instanceof WsException) return { ok: false, error: String(error.getError()) };
  return { ok: false, error: error instanceof Error ? error.message : 'Unexpected error' };
}

const plain = <T extends { toJSON(): unknown }>(doc: T) => doc.toJSON() as Record<string, unknown>;

@WebSocketGateway({
  namespace: '/support',
  cors: {
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) =>
      cb(null, isAllowedOrigin(origin)),
    credentials: true,
  },
})
@UseGuards(WsJwtGuard) // custom guard on EVERY @SubscribeMessage handler
@UsePipes(
  // Validates the DTOs of WebSocket payloads; errors become WsException (sent as 'exception').
  new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (errors) =>
      new WsException(errors.flatMap((e) => Object.values(e.constraints ?? {})).join(', ') || 'Invalid payload'),
  }),
)
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer() server: Namespace; // the "/support" namespace

  constructor(
    private readonly jwt: JwtService, // global JwtModule (app.module.ts), same JWT_SECRET as auth-service
    private readonly chat: ChatService,
  ) {}

  // ── connection lifecycle ───────────────────────────────────────────────────────────
  // Guards do not run on connection, so the token is verified here, ONCE per socket.
  handleConnection(client: Socket): void {
    const token: unknown = client.handshake.auth?.token;
    try {
      if (typeof token !== 'string' || token === '') throw new Error('Missing token');
      const payload = this.jwt.verify<JwtPayload>(token);
      const user: ChatUser = { sub: payload.sub, name: payload.name, role: payload.role };
      client.data.user = user;
      if (user.role === 'admin') void client.join(AGENTS_ROOM);
      this.logger.log(`connected ${client.id} (${user.role} ${user.sub})`);
    } catch {
      client.emit('exception', { status: 'error', message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`disconnected ${client.id}`);
  }

  // ── client → server events (each returns an ack) ──────────────────────────────────

  @SubscribeMessage('join_conversation')
  async joinConversation(@ConnectedSocket() client: Socket, @MessageBody() dto: JoinConversationDto): Promise<Ack> {
    try {
      const user: ChatUser = client.data.user;
      const conversation = await this.chat.getOne(user, dto.conversationId); // access check
      const messages = await this.chat.getMessages(user, dto.conversationId, { limit: 50 });
      await client.join(conversationRoom(dto.conversationId));
      return { ok: true, conversation: plain(conversation), messages: messages.map(plain) };
    } catch (error) {
      return fail(error);
    }
  }

  @SubscribeMessage('leave_conversation')
  async leaveConversation(@ConnectedSocket() client: Socket, @MessageBody() dto: JoinConversationDto): Promise<Ack> {
    await client.leave(conversationRoom(dto.conversationId));
    return { ok: true };
  }

  @SubscribeMessage('send_message')
  async sendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody(SanitizeMessagePipe) dto: SendMessageDto, // custom pipe on a WebSocket body
  ): Promise<Ack> {
    try {
      // 1. persist FIRST (survives a failed emit or a reconnect) ...
      const { message } = await this.chat.saveMessage(client.data.user, dto.conversationId, dto.text);
      const payload = plain(message);
      // 2. ... then broadcast to everyone in the conversation room
      this.server.to(conversationRoom(dto.conversationId)).emit('message_received', payload);
      if (message.senderRole === 'customer') {
        this.server.to(AGENTS_ROOM).emit('new_customer_message', { conversationId: dto.conversationId, text: dto.text });
      }
      return { ok: true, message: payload };
    } catch (error) {
      return fail(error);
    }
  }

  @SubscribeMessage('typing')
  typing(@ConnectedSocket() client: Socket, @MessageBody() dto: TypingDto): Ack {
    const room = conversationRoom(dto.conversationId);
    // Only sockets that joined (and so passed the access check) may send typing events.
    if (!client.rooms.has(room)) return { ok: false, error: 'Join the conversation first' };
    const user: ChatUser = client.data.user;
    // client.to(room) = everyone in the room EXCEPT the sender
    client.to(room).emit('user_typing', {
      conversationId: dto.conversationId,
      userId: user.sub,
      name: user.name,
      isTyping: dto.isTyping,
    });
    return { ok: true };
  }

  @SubscribeMessage('agent_join')
  async agentJoin(@ConnectedSocket() client: Socket, @MessageBody() dto: JoinConversationDto): Promise<Ack> {
    const user: ChatUser = client.data.user;
    if (user.role !== 'admin') return { ok: false, error: 'Forbidden' };
    try {
      const conversation = await this.chat.assignAgent(user, dto.conversationId);
      const messages = await this.chat.getMessages(user, dto.conversationId, { limit: 50 });
      await client.join(conversationRoom(dto.conversationId));
      this.emitAgentJoined(conversation);
      return { ok: true, conversation: plain(conversation), messages: messages.map(plain) };
    } catch (error) {
      return fail(error);
    }
  }

  @SubscribeMessage('close_conversation')
  async closeConversation(@ConnectedSocket() client: Socket, @MessageBody() dto: JoinConversationDto): Promise<Ack> {
    try {
      const user: ChatUser = client.data.user;
      const conversation = await this.chat.close(user, dto.conversationId);
      this.emitConversationClosed(conversation, user);
      return { ok: true, conversation: plain(conversation) };
    } catch (error) {
      return fail(error);
    }
  }

  // ── server → client broadcasts (also called by ChatController for REST actions) ───

  emitConversationCreated(conversation: ConversationDocument): void {
    this.server.to(AGENTS_ROOM).emit('conversation_created', { conversation: plain(conversation) });
  }

  emitAgentJoined(conversation: ConversationDocument): void {
    const id = String(conversation._id);
    this.server.to(conversationRoom(id)).emit('agent_joined', {
      conversationId: id,
      agentId: conversation.agentId,
      agentName: conversation.agentName,
    });
    this.server.to(AGENTS_ROOM).emit('conversation_updated', { conversation: plain(conversation) });
  }

  emitConversationClosed(conversation: ConversationDocument, closedByUser: ChatUser): void {
    const id = String(conversation._id);
    const closedBy = conversation.customerId === closedByUser.sub ? 'customer' : 'agent';
    this.server.to(conversationRoom(id)).emit('conversation_closed', { conversationId: id, closedBy });
    this.server.to(AGENTS_ROOM).emit('conversation_updated', { conversation: plain(conversation) });
  }
}
