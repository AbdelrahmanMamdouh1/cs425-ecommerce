'use client';
import { pretty, type Conversation } from './types';

interface Props {
  items: Conversation[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  unread?: Set<string>; // agent console: conversations with new customer messages
  emptyText?: string;
}

const BADGE: Record<Conversation['status'], string> = {
  OPEN: 'bg-amber-100 text-amber-800',
  ASSIGNED: 'bg-blue-100 text-blue-800',
  CLOSED: 'bg-slate-200 text-slate-600',
};

export default function ConversationList({ items, selectedId, onSelect, unread, emptyText = 'No conversations yet.' }: Props) {
  if (items.length === 0) return <p className="text-sm text-slate-500">{emptyText}</p>;
  return (
    <ul className="space-y-2">
      {items.map((c) => (
        <li key={c.id}>
          <button
            onClick={() => onSelect(c.id)}
            className={`w-full rounded border px-3 py-2 text-left text-sm hover:bg-slate-50 ${
              c.id === selectedId ? 'border-[var(--brand)] bg-blue-50' : 'border-slate-200 bg-white'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="flex-1 truncate font-medium">{c.subject}</span>
              {unread?.has(c.id) && <span className="h-2 w-2 rounded-full bg-red-500" title="New message" />}
              <span className={`rounded px-1.5 text-xs ${BADGE[c.status]}`}>{pretty(c.status)}</span>
            </div>
            <p className="text-xs text-slate-500">
              {pretty(c.topicCode)} · {c.customerName} · {new Date(c.lastMessageAt).toLocaleString()}
            </p>
          </button>
        </li>
      ))}
    </ul>
  );
}
