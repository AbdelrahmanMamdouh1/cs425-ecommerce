import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import type { Socket } from 'socket.io';

// CUSTOM GUARD (WebSocket) — runs before EVERY @SubscribeMessage handler of ChatGateway.
// The token was already verified once, in ChatGateway.handleConnection, which stored the
// user in client.data.user. If it is missing, the socket is not authenticated → refuse.
@Injectable()
export class WsJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const client = context.switchToWs().getClient<Socket>();
    if (!client.data?.user) {
      throw new WsException('Unauthorized');
    }
    return true;
  }
}
