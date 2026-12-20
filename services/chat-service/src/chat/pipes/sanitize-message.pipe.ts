import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { MAX_MESSAGE_LENGTH } from '../constants/chat.constants';

/**
 * Cleans a chat message:
 *   1. removes HTML tags  ("<b>hi</b>" → "hi", "<script>x</script>" → "x")
 *   2. collapses runs of spaces/new lines into one space and trims the ends
 * Returns null if the result is empty or longer than 1000 characters.
 */
export function sanitizeText(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const text = input
    .replace(/<[^>]*>/g, '') // strip tags
    .replace(/\s+/g, ' ') // collapse whitespace
    .trim();
  if (text.length < 1 || text.length > MAX_MESSAGE_LENGTH) return null;
  return text;
}

const ERROR = `Message must be 1-${MAX_MESSAGE_LENGTH} characters (HTML is removed)`;

/**
 * CUSTOM PIPE — used on the WebSocket send_message body: @MessageBody(SanitizeMessagePipe) dto.
 * Works on an object with a "text" field ({conversationId, text}) OR on a plain string.
 *
 * Why two classes? A pipe cannot tell by itself whether it runs for HTTP or WebSocket,
 * and the two need different errors: WebSocket clients understand WsException (sent as the
 * 'exception' event), HTTP clients need BadRequestException (400). The cleaning logic is
 * shared; only fail() differs.
 */
@Injectable()
export class SanitizeMessagePipe implements PipeTransform {
  transform(value: unknown): unknown {
    if (value !== null && typeof value === 'object' && 'text' in value) {
      const text = sanitizeText((value as { text: unknown }).text);
      if (text === null) this.fail();
      return { ...(value as object), text };
    }
    const text = sanitizeText(value);
    if (text === null) this.fail();
    return text;
  }

  protected fail(): never {
    throw new WsException(ERROR);
  }
}

/** Same cleaning for HTTP bodies (firstMessage of POST /chat/conversations) → 400 on bad input. */
@Injectable()
export class HttpSanitizeMessagePipe extends SanitizeMessagePipe {
  protected fail(): never {
    throw new BadRequestException(ERROR);
  }
}
