'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Plus, Search, SearchX, UsersRound } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Reveal from '@/components/Reveal';
import Sidebar from '@/components/Sidebar';
import ChatPane from '@/components/ChatPane';
import { getConversations, getPresence, getUsers } from '@/lib/db';
import { getCachedConversations, putCachedConversations } from '@/lib/offline/db';
import { isOnline, notifyUnreadChanged, timeAgo, usePresence, useSession } from '@/lib/client';

export default function MessagesPage() {
  const router = useRouter();
  const session = useSession();
  const [convs, setConvs] = useState(null);
  const [people, setPeople] = useState([]);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const chatParam = new URLSearchParams(window.location.search).get('chat');
    if (chatParam) setSelected(chatParam);
  }, []);
  const [filter, setFilter] = useState(() => {
    try { return sessionStorage.getItem('merit-messages-filter') || ''; } catch { return ''; }
  });
  const [presenceMap, setPresenceMap] = useState({});
  const listScrollRef = useRef(null);
  const searchRef = useRef(null);
  const restoredRef = useRef(false);
  const convSigRef = useRef('');
  const convsLoadedRef = useRef(false);

  const scrollStorageKey = session?.username ? `merit-messages-scroll:${session.username}` : '';

  useEffect(() => {
    if (!session) return;
    let alive = true;
    // Instant first render from the per-user IndexedDB cache, then refresh in
    // the background. Returning from a conversation must not blank the list.
    getCachedConversations(session.username).then((cached) => {
      if (alive && cached.length && !convsLoadedRef.current) {
        setConvs(cached);
        convSigRef.current = JSON.stringify(cached.map((c) => [c.id, c.lastAt, c.unreadCount, c.lastMessage]));
      }
    }).catch(() => {});
    const loadConvs = async () => {
      try {
        const c = await getConversations(session.username);
        if (!alive) return;
        const sig = JSON.stringify(c.map((x) => [x.id, x.lastAt, x.unreadCount, x.lastMessage]));
        if (sig !== convSigRef.current) {
          convSigRef.current = sig;
          setConvs(c);
          putCachedConversations(session.username, c).catch(() => {});
          // real online state per conversation partner (no fake dots)
          const entries = await Promise.all(c.map(async (cv) => [cv.withUsername, isOnline(await getPresence(cv.withUsername).catch(() => null))]));
          if (alive) setPresenceMap(Object.fromEntries(entries));
        }
        convsLoadedRef.current = true;
      } catch {
        if (alive && typeof navigator !== 'undefined' && !navigator.onLine) {
          getCachedConversations(session.username).then((cached) => { if (alive && cached.length) setConvs(cached); }).catch(() => {});
        }
      }
    };
    loadConvs();
    const iv = setInterval(loadConvs, 8000);
    window.addEventListener('deshbook-unread-changed', loadConvs);
    getUsers().then((remote) => {
      const byName = new Map();
      (remote || []).forEach((u) => { if (u.username && u.username !== session.username) byName.set(u.username.toLowerCase(), u); });
      if (alive) setPeople([...byName.values()]);
    }).catch(() => {});
    return () => { alive = false; clearInterval(iv); window.removeEventListener('deshbook-unread-changed', loadConvs); };
  }, [session]);

  // Restore this user's list position when returning from a conversation.
  useEffect(() => {
    const el = listScrollRef.current;
    if (!el || convs === null || restoredRef.current) return;
    restoredRef.current = true;
    try {
      const saved = Number(sessionStorage.getItem(scrollStorageKey) || 0);
      if (saved > 0) el.scrollTop = saved;
    } catch {}
  }, [convs, scrollStorageKey]);

  const onListScroll = () => {
    const el = listScrollRef.current;
    if (!el || !scrollStorageKey) return;
    try { sessionStorage.setItem(scrollStorageKey, String(el.scrollTop)); } catch {}
  };

  const openChat = (username) => {
    // Mobile: full-page chat. Desktop: inline pane on the right.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches) {
      router.push(`/messages/${username}`);
    } else {
      setSelected(username);
    }
  };

  if (!session) {
    // Proxy redirects logged-out visitors before this renders; skeleton meanwhile.
    return <main className="single-col"><div className="skeleton" style={{ minHeight: 360 }} /></main>;
  }

  const q = filter.trim().toLowerCase();
  const visibleConvs = (convs || []).filter((c) => !q || (c.withName || c.withUsername || '').toLowerCase().includes(q));
  const visiblePeople = people.filter((u) => !convs?.some((c) => c.withUsername === u.username));

  return (
    <div className="app-shell messages-app-shell">
      <Sidebar />
    <main className="messages-shell">
      {/* Conversation list */}
      <section className="messages-list glass-card" aria-label="Conversation list">
        <div className="messages-list-head">
          <div className="flex items-center justify-between gap-2">
            <h1 className="page-title !text-[22px]">Messages</h1>
            <button
              type="button"
              className="icon-btn messages-new-btn"
              aria-label="Start a new message"
              title="Start a new message"
              onClick={() => {
                setFilter('');
                try { sessionStorage.removeItem('merit-messages-filter'); } catch {}
                searchRef.current?.focus();
                listScrollRef.current?.scrollTo({ top: listScrollRef.current.scrollHeight, behavior: 'smooth' });
              }}
            >
              <Plus size={19} />
            </button>
          </div>
          <p className="messages-list-caption">CHATS</p>
          <div className="conv-search">
            <Search size={16} className="shrink-0 text-[var(--ink3)]" />
            <input ref={searchRef} value={filter} onChange={(e) => { setFilter(e.target.value); try { sessionStorage.setItem('merit-messages-filter', e.target.value); } catch {} }} placeholder="Search Messenger" aria-label="Search conversations" />
          </div>
        </div>

        <div className="messages-list-scroll" ref={listScrollRef} onScroll={onListScroll}>
          {convs === null ? (
            <div className="grid gap-2.5 p-3"><div className="skeleton" style={{ minHeight: 64 }} /><div className="skeleton" style={{ minHeight: 64 }} /></div>
          ) : visibleConvs.length === 0 ? (
            <p className="px-4 pb-4 pt-2 text-center text-[13.5px] font-semibold text-[var(--ink3)]">
              {q ? 'No matches found.' : 'No conversations yet. Message someone below.'}
            </p>
          ) : (
            <div className="grid gap-1 px-2 pb-2">
              {visibleConvs.map((c, i) => {
                const unread = c.unreadCount > 0;
                const isSel = selected === c.withUsername;
                return (
                  <Reveal key={c.id} delay={Math.min(i * 40, 200)}>
                    <button type="button" onClick={() => openChat(c.withUsername)} className={`conv-row w-full text-left ${unread ? 'is-unread' : ''} ${isSel ? 'is-selected' : ''}`} aria-label={`Chat with ${c.withName}${unread ? `, ${c.unreadCount} unread` : ''}`}>
                      <span className="relative shrink-0">
                        <Avatar name={c.withName} src={c.avatar} size={44} />
                        {presenceMap[c.withUsername] && <span className="online-dot" aria-label="Online" />}
                        {unread && <span className="unread-badge">{c.unreadCount}</span>}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className={`block truncate text-[15px] ${unread ? 'text-[var(--ink)]' : 'text-[var(--ink2)] font-bold'}`}>{c.withName}</b>
                        <small className={`block truncate text-[13px] ${unread ? 'font-bold text-[var(--ink)]' : 'text-[var(--ink3)]'}`}>{c.lastFrom && session.username && c.lastFrom.toLowerCase() === session.username.toLowerCase() ? `You: ${c.lastMessage || ''}` : c.lastMessage || 'Send a message'}</small>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1.5">
                        <small className={`text-[12px] ${unread ? 'font-bold text-[var(--cmyk-m)]' : 'text-[var(--ink3)]'}`}>{c.lastAt ? timeAgo(c.lastAt) : ''}</small>
                        {unread && <span className="unread-dot" aria-hidden="true" />}
                      </span>
                    </button>
                  </Reveal>
                );
              })}
            </div>
          )}

          {visiblePeople.length > 0 && !q && (
            <div className="border-t border-[var(--line)] px-4 pb-4 pt-3">
              <b className="flex items-center gap-1.5 text-[13px] font-extrabold uppercase tracking-wide text-[var(--ink3)]"><UsersRound size={14} /> Start a new message</b>
              <div className="mt-2 grid gap-1">
                {visiblePeople.map((u) => (
                  <button key={u.username} type="button" onClick={() => openChat(u.username)} className="conv-row w-full text-left">
                    <Avatar name={u.name} src={u.avatar} size={40} />
                    <span className="min-w-0">
                      <b className="block truncate text-[14.5px] text-[var(--ink)]">{u.name}</b>
                      <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{u.username}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {visiblePeople.length === 0 && !convs?.length && !q && (
            <p className="flex items-center justify-center gap-1.5 px-4 pb-4 text-[12.5px] text-[var(--ink3)]"><SearchX size={14} /> Add someone from the Friends page</p>
          )}
        </div>
      </section>

      {/* Chat pane (desktop) */}
      <section className="messages-right glass-card" aria-label="Chat">
        {selected ? (
          <ChatPane key={selected} otherUsername={selected} />
        ) : (
          <div className="chat-placeholder">
            <span className="chat-placeholder-ico"><MessageCircle size={44} /></span>
            <b>Your messages</b>
            <p>Pick a conversation on the left, or start a new message.</p>
          </div>
        )}
      </section>
    </main>
    </div>
  );
}
