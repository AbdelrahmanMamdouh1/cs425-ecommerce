'use client';
/**
 * useSupportSocket — React hook around socket.io-client for the live support chat (WebSockets).
 *
 * Why WebSockets: chat is two-way and needs low latency. One socket stays open and both sides
 * can send at any time (SSE is one-way; polling adds delay and many requests).
 *
 * Event flow (see services/chat-service/src/chat/chat.gateway.ts):
 *   connect with the JWT  → server verifies it (admins join the "agents" room)
 *   join_conversation     → ack {ok, conversation, messages}   (we enter room conv:<id>)
 *   send_message          → saved in MongoDB, then everyone in the room gets message_received
 *   typing                → the others get user_typing
 *   agent_join (admin)    → the room gets agent_joined
 *   close_conversation    → the room gets conversation_closed
 *
 * Socket.IO reconnects automatically; rooms are lost on reconnect, so ChatWindow joins again
 * whenever status becomes 'connected'.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { WS_URL } from '@/lib/api';
import { getToken } from '@/lib/auth';
import type { ChatMessage, Conversation } from './types';

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting' | 'unauthorized';

export type Ack<T> = ({ ok: true } & T) | { ok: false; error: string };

export function useSupportSocket() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [status, setStatus] = useState<SocketStatus>('connecting');

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setStatus('unauthorized');
      return;
    }
    const s = io(`${WS_URL}/support`, {
      path: '/socket.io',
      auth: { token }, // read by ChatGateway.handleConnection
      transports: ['websocket', 'polling'], // try a real WebSocket first, fall back to long-polling
    });
    s.on('connect', () => setStatus('connected'));
    s.on('connect_error', () => setStatus('reconnecting'));
    // "io server disconnect" = the server kicked us (invalid token) → Socket.IO will not retry.
    s.on('disconnect', (reason) => setStatus(reason === 'io server disconnect' ? 'unauthorized' : 'reconnecting'));
    setSocket(s);
    return () => {
      s.disconnect(); // close the socket when the page is left
    };
  }, []);

  /**
   * Emits an event and waits for the server's ack. If the server answers with an 'exception'
   * event instead (WsJwtGuard, ValidationPipe, SanitizeMessagePipe), the promise resolves with ok:false.
   */
  const request = useCallback(
    <T>(event: string, payload: unknown): Promise<Ack<T>> =>
      new Promise((resolve) => {
        if (!socket?.connected) return resolve({ ok: false, error: 'Not connected, retrying…' });
        const onException = (e: { message?: string }) => resolve({ ok: false, error: e?.message ?? 'Error' });
        socket.once('exception', onException);
        socket.timeout(8000).emit(event, payload, (err: Error | null, res: Ack<T>) => {
          socket.off('exception', onException);
          resolve(err ? { ok: false, error: 'The server did not answer' } : res);
        });
      }),
    [socket],
  );

  /** Subscribe to a server event; returns the unsubscribe function (use it in useEffect cleanup). */
  const on = useCallback(
    <T>(event: string, handler: (data: T) => void) => {
      socket?.on(event, handler);
      return () => {
        socket?.off(event, handler);
      };
    },
    [socket],
  );

  // useMemo: the same object is returned until the socket or its status changes,
  // so components can safely use these functions in useEffect dependencies.
  return useMemo(
    () => ({
      status,
      on,
      join: (conversationId: string) => request<JoinPayload>('join_conversation', { conversationId }),
      leave: (conversationId: string) => request<object>('leave_conversation', { conversationId }),
      send: (conversationId: string, text: string) => request<{ message: ChatMessage }>('send_message', { conversationId, text }),
      typing: (conversationId: string, isTyping: boolean) => {
        socket?.emit('typing', { conversationId, isTyping });
      },
      agentJoin: (conversationId: string) => request<JoinPayload>('agent_join', { conversationId }),
      close: (conversationId: string) => request<{ conversation: Conversation }>('close_conversation', { conversationId }),
    }),
    [status, on, request, socket],
  );
}

type JoinPayload = { conversation: Conversation; messages: ChatMessage[] };

export type SupportSocket = ReturnType<typeof useSupportSocket>;
