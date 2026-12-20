'use client';
/**
 * ChatWindow — one live conversation (used by the customer page AND the agent console).
 * Real-time with WebSockets: joins room conv:<id>, shows message_received, user_typing,
 * agent_joined and conversation_closed events as they arrive. History comes from MongoDB
 * (join ack), so a refresh shows the same messages.
 */
import { useEffect, useRef, useState } from 'react';
import type { SessionUser } from '@/lib/types';
import { pretty, type ChatMessage, type Conversation } from './types';
import type { SupportSocket } from './useSupportSocket';

interface Props {
  socket: SupportSocket;
  conversationId: string;
  me: SessionUser;
  isAgent?: boolean; // agent console: shows "Join" and the order snapshot
  onConversationChange?: (conversation: Conversation) => void;
}

const TYPING_STOP_MS = 1500; // "typing" ends 1.5 s after the last key press

export default function ChatWindow({ socket, conversationId, me, isAgent = false, onConversationChange }: Props) {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [typingName, setTypingName] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const changeRef = useRef(onConversationChange);
  changeRef.current = onConversationChange;

  // Tell the parent page (list badges) whenever this conversation changes.
  useEffect(() => {
    if (conversation) changeRef.current?.(conversation);
  }, [conversation]);
  // Adds a message once (the sender gets it twice: in the ack and in the room broadcast).
  const addMessage = (m: ChatMessage) => setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));

  // Join the room whenever the conversation changes or the socket (re)connects.
  const { status, join, leave } = socket;
  useEffect(() => {
    if (status !== 'connected') return;
    let cancelled = false;
    setError(null);
    setBanner(null);
    setTypingName(null);
    join(conversationId).then((ack) => {
      if (cancelled) return;
      if (!ack.ok) return setError(ack.error);
      setConversation(ack.conversation);
      setMessages(ack.messages);
    });
    return () => {
      cancelled = true;
      void leave(conversationId);
    };
  }, [status, conversationId, join, leave]);

  // Live events for THIS conversation.
  const { on } = socket;
  useEffect(() => {
    const offs = [
      on<ChatMessage>('message_received', (m) => {
        if (m.conversationId === conversationId) addMessage(m);
      }),
      on<{ conversationId: string; name: string; isTyping: boolean }>('user_typing', (e) => {
        if (e.conversationId === conversationId) setTypingName(e.isTyping ? e.name : null);
      }),
      on<{ conversationId: string; agentName: string; agentId: string }>('agent_joined', (e) => {
        if (e.conversationId !== conversationId) return;
        setBanner(`${e.agentName} joined the conversation`);
        setConversation((c) => (c ? { ...c, status: 'ASSIGNED', agentId: e.agentId, agentName: e.agentName } : c));
      }),
      on<{ conversationId: string; closedBy: string }>('conversation_closed', (e) => {
        if (e.conversationId !== conversationId) return;
        setBanner(`Conversation closed by the ${e.closedBy}`);
        setConversation((c) => (c ? { ...c, status: 'CLOSED' } : c));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [on, conversationId]);

  // Auto-scroll to the newest message.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingName]);

  // Typing indicator: send isTyping=true once, then false after 1.5 s without key presses.
  const onType = (value: string) => {
    setText(value);
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.typing(conversationId, true);
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.typing(conversationId, false);
    }, TYPING_STOP_MS);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    const ack = await socket.send(conversationId, text);
    setSending(false);
    if (!ack.ok) return setError(ack.error);
    setError(null);
    addMessage(ack.message);
    setText('');
    if (typingTimer.current) clearTimeout(typingTimer.current);
    isTypingRef.current = false;
    socket.typing(conversationId, false);
  };

  const agentJoin = async () => {
    const ack = await socket.agentJoin(conversationId);
    if (!ack.ok) return setError(ack.error);
    setConversation(ack.conversation);
    setMessages(ack.messages);
  };

  const close = async () => {
    const ack = await socket.close(conversationId);
    if (!ack.ok) return setError(ack.error);
    setConversation(ack.conversation);
  };

  const closed = conversation?.status === 'CLOSED';
  const mustJoin = isAgent && conversation?.status === 'OPEN';

  return (
    <section className="flex h-[32rem] flex-col rounded-lg border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex-1">
          <h2 className="font-semibold">{conversation?.subject ?? 'Loading…'}</h2>
          {conversation && (
            <p className="text-xs text-slate-500">
              {pretty(conversation.topicCode)} · {pretty(conversation.status)}
              {conversation.agentName && ` · agent: ${conversation.agentName}`}
              {isAgent && ` · customer: ${conversation.customerName}`}
            </p>
          )}
        </div>
        <StatusDot status={status} />
        {mustJoin && (
          <button onClick={agentJoin} className="rounded bg-[var(--brand)] px-3 py-1 text-sm text-white">
            Join
          </button>
        )}
        {conversation && !closed && (
          <button onClick={close} className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100">
            Close
          </button>
        )}
      </header>

      {isAgent && conversation?.order && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">
          Order {conversation.order.orderId} · {pretty(conversation.order.status)} · {conversation.order.total.toFixed(2)} EGP
        </div>
      )}
      {banner && <div className="bg-emerald-50 px-4 py-2 text-sm text-emerald-800">{banner}</div>}

      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-3">
        {messages.map((m) => {
          const mine = m.senderId === me.id;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${mine ? 'bg-[var(--brand)] text-white' : 'bg-slate-100'}`}>
                {!mine && (
                  <p className="text-xs font-semibold opacity-70">
                    {m.senderName} {m.senderRole === 'agent' && '(support)'}
                  </p>
                )}
                <p className="whitespace-pre-wrap break-words">{m.text}</p>
                <p className="mt-1 text-right text-[10px] opacity-60">{new Date(m.createdAt).toLocaleTimeString()}</p>
              </div>
            </div>
          );
        })}
        {typingName && <p className="text-xs italic text-slate-500">{typingName} is typing…</p>}
        <div ref={bottomRef} />
      </div>

      {error && <p className="px-4 pb-1 text-sm text-red-600">{error}</p>}
      <form onSubmit={send} className="flex gap-2 border-t border-slate-200 p-3">
        <input
          value={text}
          onChange={(e) => onType(e.target.value)}
          disabled={closed || mustJoin || status !== 'connected'}
          maxLength={1000}
          placeholder={closed ? 'This conversation is closed' : mustJoin ? 'Join the conversation to reply' : 'Type a message…'}
          className="flex-1 rounded border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
        />
        <button
          type="submit"
          disabled={closed || mustJoin || sending || !text.trim() || status !== 'connected'}
          className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}

function StatusDot({ status }: { status: SupportSocket['status'] }) {
  const color = { connected: 'bg-emerald-500', connecting: 'bg-amber-400', reconnecting: 'bg-amber-400', unauthorized: 'bg-red-500' }[status];
  return (
    <span className="flex items-center gap-1 text-xs text-slate-500">
      <span className={`inline-block h-2 w-2 rounded-full ${color}`} />
      {status}
    </span>
  );
}
