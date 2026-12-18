import { IsBoolean, IsMongoId } from 'class-validator';

// Payload of join_conversation, leave_conversation, agent_join and close_conversation.
export class JoinConversationDto {
  @IsMongoId() conversationId: string;
}

// Payload of typing: { "conversationId": "...", "isTyping": true }
export class TypingDto extends JoinConversationDto {
  @IsBoolean() isTyping: boolean;
}
