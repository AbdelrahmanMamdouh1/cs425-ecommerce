import { IsMongoId, IsString } from 'class-validator';

// WebSocket send_message payload: { "conversationId": "...", "text": "Hello" }.
// The text length (1–1000 after trimming) is checked by SanitizeMessagePipe.
export class SendMessageDto {
  @IsMongoId() conversationId: string;
  @IsString() text: string;
}
