// Rendering: CSR — because a WebSocket only exists in the browser, the chat is fully interactive,
// and the data is private to the logged-in customer (loaded after page load with clientFetch).
'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import ChatWindow from '@/components/retaj/ChatWindow';
import ConversationList from '@/components/retaj/ConversationList';
import { pretty, type Conversation, type Topic } from '@/components/retaj/types';
import { useSupportSocket } from '@/components/retaj/useSupportSocket';
import { clientFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import type { Paginated, SessionUser } from '@/lib/types';

export default function SupportChatPage() {
  // useSearchParams() needs a Suspense boundary in a client page.
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <SupportChat />
    </Suspense>
  );
}

function SupportChat() {
  const router = useRouter();
  const selectedId = useSearchParams().get('c'); // ?c=<conversationId> selects a conversation
  const socket = useSupportSocket();

  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const select = (id: string) => router.replace(`/support/chat?c=${id}`);

  const load = useCallback(async () => {
    try {
      const page = await clientFetch<Paginated<Conversation>>('/chat/conversations?limit=50');
      setConversations(page.items);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  // CSR data loading: runs in the browser after the first render.
  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (!u) return;
    void load();
    clientFetch<Topic[]>('/chat/topics').then(setTopics).catch(() => setTopics([]));
  }, [load]);

  const onCreated = (c: Conversation) => {
    setConversations((list) => [c, ...list]);
    setShowForm(false);
    select(c.id);
  };

  const onConversationChange = useCallback((c: Conversation) => {
    setConversations((list) => list.map((x) => (x.id === c.id ? c : x)));
  }, []);

  if (user === undefined) return <p>Loading…</p>;
  if (user === null) {
    return (
      <p>
        Please <Link href="/login" className="text-[var(--brand)] underline">log in</Link> to chat with support.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <h1 className="flex-1 text-2xl font-bold">Support chat</h1>
        <button onClick={() => setShowForm((v) => !v)} className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white">
          {showForm ? 'Cancel' : 'New conversation'}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {showForm && <NewConversationForm topics={topics} onCreated={onCreated} />}

      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <aside>
          <h2 className="mb-2 text-sm font-semibold text-slate-500">My conversations</h2>
          <ConversationList items={conversations} selectedId={selectedId} onSelect={select} />
        </aside>
        {selectedId ? (
          <ChatWindow
            key={selectedId}
            socket={socket}
            conversationId={selectedId}
            me={user}
            onConversationChange={onConversationChange}
          />
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-slate-500">
            Select a conversation or start a new one.
          </p>
        )}
      </div>
    </div>
  );
}

function NewConversationForm({ topics, onCreated }: { topics: Topic[]; onCreated: (c: Conversation) => void }) {
  const [topicCode, setTopicCode] = useState('');
  const [subject, setSubject] = useState('');
  const [orderId, setOrderId] = useState('');
  const [firstMessage, setFirstMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Pre-select the first topic, or the one from /support?topic=... links.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('topic');
    if (!topicCode && topics.length) setTopicCode(topics.some((t) => t.code === fromUrl) ? fromUrl! : topics[0].code);
  }, [topics, topicCode]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const conversation = await clientFetch<Conversation>('/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ topicCode, subject, firstMessage, ...(orderId.trim() && { orderId: orderId.trim() }) }),
      });
      onCreated(conversation);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-2">
      <label className="text-sm">
        Topic
        <select value={topicCode} onChange={(e) => setTopicCode(e.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-2">
          {topics.map((t) => (
            <option key={t.code} value={t.code}>
              {t.title || pretty(t.code)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm">
        Order id (optional)
        <input value={orderId} onChange={(e) => setOrderId(e.target.value)} placeholder="6660aa11bb22cc33dd44ee55" className="mt-1 w-full rounded border border-slate-300 px-2 py-2 font-mono" />
      </label>
      <label className="text-sm md:col-span-2">
        Subject
        <input value={subject} onChange={(e) => setSubject(e.target.value)} required minLength={3} maxLength={120} className="mt-1 w-full rounded border border-slate-300 px-2 py-2" />
      </label>
      <label className="text-sm md:col-span-2">
        Message
        <textarea value={firstMessage} onChange={(e) => setFirstMessage(e.target.value)} required maxLength={1000} rows={3} className="mt-1 w-full rounded border border-slate-300 px-2 py-2" />
      </label>
      {error && <p className="text-sm text-red-600 md:col-span-2">{error}</p>}
      <button disabled={busy || !topicCode} className="rounded bg-[var(--brand)] px-4 py-2 text-sm text-white disabled:opacity-50 md:col-span-2 md:justify-self-start">
        {busy ? 'Sending…' : 'Start conversation'}
      </button>
    </form>
  );
}
