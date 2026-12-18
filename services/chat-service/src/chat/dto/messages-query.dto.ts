import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';
import { CONVERSATION_STATUSES, ConversationStatus } from '../constants/chat.constants';

// GET /chat/conversations/:id/messages?before=<ISO date>&limit=50
// "before" = load older messages (infinite scroll): only messages created before this time.
export class MessagesQueryDto {
  @IsOptional() @IsISO8601() before?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit: number = 50;
}

// GET /chat/conversations?status=open&page=1&limit=20
export class ListConversationsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(CONVERSATION_STATUSES)
  status?: ConversationStatus;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit: number = 20;
}
