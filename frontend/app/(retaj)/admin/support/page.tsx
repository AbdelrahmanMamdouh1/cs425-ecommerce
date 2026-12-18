// Rendering: CSR — because the agent console lives on a WebSocket (only in the browser),
// updates live as customers write, and is private to admins.
'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ChatWindow from '@/components/retaj/ChatWindow';
import ConversationList from '@/components/retaj/ConversationList';
import type { Conversation } from '@/components/retaj/types';
import { useSupportSocket } from '@/components/retaj/useSupportSocket';
import { clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import type { Paginated, SessionUser } from '@/lib/types';

export default function AdminSupportPage() {
  const socket = useSupportSocket();
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unread, setUnread] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  // Insert or replace a conversation and keep the newest activity first.
  const upsert = useCallback((c: Conversation) => {
    setConversations((list) =>
      [c, ...list.filter((x) => x.id !== c.id)].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt)),
    );
  }, []);

  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (u?.role !== 'admin') return;
    clientFetch<Paginated<Conversation>>('/chat/conversations?limit=100')
      .then((page) => setConversations(page.items))
      .catch((e) => setError((e as Error).message));
  }, []);

  // Live updates for the console (admins are in the "agents" room).
  const { on } = socket;
  useEffect(() => {
    const offs = [
      on<{ conversation: Conversation }>('conversation_created', ({ conversation }) => upsert(conversation)),
      on<{ conversation: Conversation }>('conversation_updated', ({ conversation }) => upsert(conversation)),
      on<{ conversationId: string }>('new_customer_message', ({ conversationId }) => {
        setConversations((list) => {
          const c = list.find((x) => x.id === conversationId);
          if (!c) return list;
          const bumped = { ...c, lastMessageAt: new Date().toISOString() };
          return [bumped, ...list.filter((x) => x.id !== conversationId)];
        });
        setUnread((s) => new Set(s).add(conversationId));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, [on, upsert]);

  const select = (id: string) => {
    setSelectedId(id);
    setUnread((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  };

  const columns = useMemo(() => {
    const me = user?.id;
    return {
      waiting: conversations.filter((c) => c.status === 'OPEN'),
      mine: conversations.filter((c) => c.status === 'ASSIGNED' && c.agentId === me),
      others: conversations.filter((c) => c.status === 'ASSIGNED' && c.agentId !== me),
      closed: conversations.filter((c) => c.status === 'CLOSED'),
    };
  }, [conversations, user]);

  if (user === undefined) return <p>Loading…</p>;
  if (user === null) {
    return (
      <p>
        Please <Link href="/login" className="text-[var(--brand)] underline">log in</Link> as an admin.
      </p>
    );
  }
  if (user.role !== 'admin') {
    return <p className="rounded bg-red-50 p-4 text-red-700">403 — the support console is only for admins.</p>;
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Support console</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
        <aside className="space-y-5">
          <Column title={`Waiting (${columns.waiting.length})`}>
            <ConversationList items={columns.waiting} selectedId={selectedId} onSelect={select} unread={unread} emptyText="Nobody is waiting." />
          </Column>
          <Column title={`Mine (${columns.mine.length})`}>
            <ConversationList items={columns.mine} selectedId={selectedId} onSelect={select} unread={unread} emptyText="Join a waiting conversation." />
          </Column>
          {columns.others.length > 0 && (
            <Column title={`Assigned to others (${columns.others.length})`}>
              <ConversationList items={columns.others} selectedId={selectedId} onSelect={select} unread={unread} />
            </Column>
          )}
          <Column title={`Closed (${columns.closed.length})`}>
            <ConversationList items={columns.closed} selectedId={selectedId} onSelect={select} emptyText="None yet." />
          </Column>
        </aside>
        {selectedId ? (
          <ChatWindow key={selectedId} socket={socket} conversationId={selectedId} me={user} isAgent onConversationChange={upsert} />
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500">
            Select a conversation. New ones appear here instantly.
          </p>
        )}
      </div>
    </div>
  );
}

function Column({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-slate-500">{title}</h2>
      {children}
    </section>
  );
}
