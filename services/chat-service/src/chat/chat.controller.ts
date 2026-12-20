import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { JwtPayload } from '../common/auth/jwt-payload.interface';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { ListConversationsQueryDto, MessagesQueryDto } from './dto/messages-query.dto';
import { Roles } from './guards/roles.decorator';
import { RolesGuard } from './guards/roles.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { HttpSanitizeMessagePipe } from './pipes/sanitize-message.pipe';

/**
 * REST API (through the gateway: /api/chat/...).
 *
 * WebSocket hooks: after a REST action that others must see live, this controller asks
 * ChatGateway to broadcast it. The controller depends on both ChatService and ChatGateway,
 * and ChatService depends on neither, so there is NO circular dependency (no forwardRef needed).
 */
@Controller('chat')
@UseInterceptors(LoggingInterceptor)
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly gateway: ChatGateway,
  ) {}

  // GET /chat/topics — PUBLIC (used by the ISR page /support)
  @Get('topics')
  topics() {
    return this.chat.listTopics();
  }

  // POST /chat/conversations — open a conversation with its first message
  @Post('conversations')
  @UseGuards(JwtAuthGuard)
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateConversationDto,
    @Body('firstMessage', HttpSanitizeMessagePipe) firstMessage: string, // strips HTML, 1–1000 chars
  ) {
    const conversation = await this.chat.createConversation(user, { ...dto, firstMessage });
    this.gateway.emitConversationCreated(conversation); // WS hook → agent console updates live
    return conversation;
  }

  // GET /chat/conversations?status=&page=&limit= — customer: mine; admin: all
  @Get('conversations')
  @UseGuards(JwtAuthGuard)
  list(@CurrentUser() user: JwtPayload, @Query() query: ListConversationsQueryDto) {
    return this.chat.listFor(user, query);
  }

  // GET /chat/conversations/:id — details + order snapshot (owner or admin)
  @Get('conversations/:id')
  @UseGuards(JwtAuthGuard)
  findOne(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.chat.getOne(user, id);
  }

  // GET /chat/conversations/:id/messages?before=&limit=50 — history (owner or admin)
  @Get('conversations/:id/messages')
  @UseGuards(JwtAuthGuard)
  async messages(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Query() query: MessagesQueryDto) {
    const items = await this.chat.getMessages(user, id, query);
    return { items, limit: query.limit };
  }

  // PATCH /chat/conversations/:id/assign — admin takes the conversation (REST twin of agent_join)
  @Patch('conversations/:id/assign')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  async assign(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const conversation = await this.chat.assignAgent(user, id);
    this.gateway.emitAgentJoined(conversation); // WS hook
    return conversation;
  }

  // PATCH /chat/conversations/:id/close — owner or admin
  @Patch('conversations/:id/close')
  @UseGuards(JwtAuthGuard)
  async close(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    const conversation = await this.chat.close(user, id);
    this.gateway.emitConversationClosed(conversation, user); // WS hook → conversation_closed
    return conversation;
  }
}
