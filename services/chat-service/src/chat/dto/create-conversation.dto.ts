import { Transform } from 'class-transformer';
import { IsIn, IsMongoId, IsOptional, IsString, Length } from 'class-validator';
import { MAX_MESSAGE_LENGTH, TOPIC_CODES } from '../constants/chat.constants';

// POST /chat/conversations
export class CreateConversationDto {
  @IsIn(TOPIC_CODES, { message: `topicCode must be one of: ${TOPIC_CODES.join(', ')}` })
  topicCode: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 120)
  subject: string;

  @IsOptional() @IsMongoId() orderId?: string;

  // Length is checked again AFTER sanitizing (HttpSanitizeMessagePipe), because removing
  // HTML tags can make a message empty, e.g. "<b></b>".
  @IsString() @Length(1, MAX_MESSAGE_LENGTH) firstMessage: string;
}
