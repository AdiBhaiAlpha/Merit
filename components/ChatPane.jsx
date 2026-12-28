'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Check, CheckCheck, Loader2, Send } from 'lucide-react';
import Avatar from './Avatar';
import { bnNum } from './icons';
import { conversationId, getConversation, getMessages, getTyping, getUsers, patchConversation, sendMessage, setTyping } from '@/lib/db';
import { getCachedMessages, putCachedMessages } from '@/lib/offline/db';
import { enqueueAction } from '@/lib/offline/queue';
import { isAnonymousSession, isOnline, notifyUnreadChanged, timeAgo, usePresence, useSession } from '@/lib/client';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// Stable component type (module level): React keeps the same DOM node across
// polls, so the indicator only animates once and then updates in place.
function SeenIndicator({ status, at, otherName, otherAvatar }) {
  if (!status) return null;
  const label = status === 'seen' ? 'Seen' : status === 'delivered' ? 'Delivered' : 'Sent';
  return (
    <div className="seen-row" aria-label={`Status: ${label}`}>
      {status === 'seen' ? (
        <>
          <span className="relative inline-block"><Avatar name={otherName} src={otherAvatar} size={16} ring={false} /><span className="seen-check"><CheckCheck size={12} strokeWidth={3} /></span></span>
          <span className="seen-word">{label} · {timeAgo(at)}</span>
        </>
      ) : status === 'delivered' ? (
        <><CheckCheck size={15} className="text-[#9aa5ad]" /><span>{label} · {timeAgo(at)}</span></>
      ) : (
        <><Check size={15} className="text-[#9aa5ad]" /><span>{label} · {timeAgo(at)}</span></>
      )}
    </div>
  );
}

export default function ChatPane({ otherUsername, showBack = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const me = session?.username || '';
  const convId = conversationId(me, otherUsername);

  const [other, setOther] = useState(null);
  const [msgs, setMsgs] = useState(null);
  const [theirMeta, setTheirMeta] = useState(null);
  const [typingOther, setTypingOther] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const presence = usePresence(otherUsername);
  const onlineNow = isOnline(presence);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const paneRef = useRef(null);
  const lastTypeRef = useRef(0);
  const marksRef = useRef({ delivered: 0, read: 0 });
  const sigRef = useRef('');
  const atBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);
  const olderAnchorRef = useRef(null);
  const draftKey = `merit-chat-draft:${convId}`;
  const [visibleCount, setVisibleCount] = useState(50);
  const [pendingBelow, setPendingBelow] = useState(0);

  // Not logged in (proxy usually catches this first) -> login, then back here.
  useEffect(() => {
    if (session === null && me === '') {
      const t = setTimeout(() => {
        if (!session) router.replace(`/login?next=${encodeURIComponent(pathname || `/messages/${otherUsername}`)}`);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [session, me, router, pathname, otherUsername]);

  const loadOther = useCallback(async () => {
    const users = (await getUsers().catch(() => [])) || [];
    const found = users.find((u) => u.username?.toLowerCase() === String(otherUsername).toLowerCase());
    setOther(found || { name: otherUsername, username: otherUsername, avatar: '' });
  }, [otherUsername]);

  const markDeliveredAndSeen = useCallback(async (list, myMeta) => {
    if (!me || !list?.length) return;
    const maxTheir = Math.max(0, ...list.filter((m) => !m.mine).map((m) => m.createdAt || 0));
    if (!maxTheir) return;
    const patch = {};
    let changed = false;
    if (maxTheir > (myMeta?.lastDeliveredAt || 0) && maxTheir > marksRef.current.delivered) {
      patch.lastDeliveredAt = maxTheir; marksRef.current.delivered = maxTheir; changed = true;
    }
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (visible && maxTheir > (myMeta?.lastReadAt || 0) && maxTheir > marksRef.current.read) {
      patch.lastReadAt = maxTheir; patch.unreadCount = 0; marksRef.current.read = maxTheir; changed = true;
    }
    if (changed) {
      await patchConversation(me, convId, patch);
      notifyUnreadChanged();
    }
  }, [me, convId]);

  const loadAll = useCallback(async () => {
    if (!me) return;
    const [list, myMeta, tMeta, t] = await Promise.all([
      getMessages(convId).catch(() => []),
      getConversation(me, convId).catch(() => null),
      getConversation(otherUsername, convId).catch(() => null),
      getTyping(convId, otherUsername).catch(() => 0),
    ]);
    let effectiveList = list;
    if (list.length) {
      putCachedMessages(convId, me, list).catch(() => {});
    } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
      effectiveList = await getCachedMessages(convId, me).catch(() => []);
    }
    const normalized = effectiveList.map((m) => ({ ...m, mine: m.from === me || m.ownerId === me || (!!session?.anonymousId && m.from === session.anonymousId) }));
    // Only touch state when something actually changed. Otherwise the
    // sent/seen indicator and bubbles would re-render (and blink) every poll.
    const sig = JSON.stringify([
      normalized.map((m) => [m.id, m.createdAt, m.text]),
      (tMeta?.lastReadAt || 0), (tMeta?.lastDeliveredAt || 0),
      !!t && Date.now() - t < 6000,
    ]);
    if (sig !== sigRef.current) {
      sigRef.current = sig;
      setMsgs((prev) => {
        if (!prev) return normalized;
        const serverIds = new Set(normalized.map((m) => m.id));
        const pending = prev.filter((m) => String(m.id).startsWith('temp-') && !serverIds.has(m.id));
        return [...normalized, ...pending].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      });
      setTheirMeta(tMeta);
      setTypingOther(!!t && Date.now() - t < 6000);
    }
    markDeliveredAndSeen(normalized, myMeta);
  }, [me, otherUsername, convId, markDeliveredAndSeen]);

  useEffect(() => { loadOther(); }, [loadOther]);
  useEffect(() => {
    if (!me) return;
    loadAll();
    const iv = setInterval(loadAll, 3000);
    return () => { clearInterval(iv); setTyping(convId, me, 0); };
  }, [me, loadAll, convId]);

  // Restore a saved draft for this conversation (this device only).
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`merit-chat-draft:${convId}`) || '';
      if (saved) setDraft(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId]);

  // Keyboard-aware resizing: the visual viewport shrinks when the IME opens.
  // Apply only that shrinkage as bottom inset on the fixed chat root; the
  // header stays put and the message viewport (flex:1) gets shorter.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const applyInset = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      paneRef.current?.style.setProperty('--chat-ime-inset', `${Math.round(keyboardHeight)}px`);
      if (atBottomRef.current && scrollRef.current) {
        requestAnimationFrame(() => {
          const el = scrollRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }
    };
    applyInset();
    viewport.addEventListener('resize', applyInset);
    viewport.addEventListener('scroll', applyInset);
    return () => {
      viewport.removeEventListener('resize', applyInset);
      viewport.removeEventListener('scroll', applyInset);
      paneRef.current?.style.setProperty('--chat-ime-inset', '0px');
    };
  }, []);

  const persistDraft = (value) => {
    try {
      if (value.trim()) sessionStorage.setItem(draftKey, value);
      else sessionStorage.removeItem(draftKey);
    } catch {}
  };

  const scrollToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    atBottomRef.current = true;
    setPendingBelow(0);
  }, []);

  // Follow the latest message only when the reader is already at the bottom
  // (or sends their own message). Reading history is never yanked downward.
  useEffect(() => {
    if (!msgs) return;
    const added = Math.max(0, msgs.length - prevMsgCountRef.current);
    const lastMine = msgs.length > 0 && msgs[msgs.length - 1]?.mine;
    prevMsgCountRef.current = msgs.length;
    if (lastMine) {
      atBottomRef.current = true;
      setPendingBelow(0);
      requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; });
    } else if (atBottomRef.current) {
      requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; });
    } else if (added > 0) {
      setPendingBelow((count) => count + added);
    }
  }, [msgs, typingOther]);

  // When older messages are prepended into the visible window, keep the
  // reader anchored to the same message instead of jumping.
  useEffect(() => {
    const anchor = olderAnchorRef.current;
    const el = scrollRef.current;
    if (!anchor || !el) return;
    el.scrollTop = anchor.top + (el.scrollHeight - anchor.height);
    olderAnchorRef.current = null;
  }, [visibleCount]);

  const onListScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    atBottomRef.current = nearBottom;
    if (nearBottom) setPendingBelow(0);
  };

  const loadOlder = () => {
    const el = scrollRef.current;
    if (el) olderAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
    setVisibleCount((count) => count + 50);
  };

  const onDraftChange = (e) => {
    const v = e.target.value;
    setDraft(v);
    persistDraft(v);
    const now = Date.now();
    if (v.trim() && now - lastTypeRef.current > 2000) {
      lastTypeRef.current = now;
      setTyping(convId, me, now);
    } else if (!v.trim()) {
      setTyping(convId, me, 0);
    }
  };

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || !me) return;
    setSending(true);
    const ts = Date.now();
    const anonNow = isAnonymousSession(session);
    const optimistic = { id: `temp-${ts}`, from: anonNow ? (session.anonymousId || 'anonymous') : me, ownerId: me, isAnonymous: anonNow, text, createdAt: ts, mine: true };
    setMsgs((m) => [...(m || []), optimistic]);
    setDraft('');
    persistDraft('');
    setTyping(convId, me, 0);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await enqueueAction({ type: 'message', userId: me, payload: {
        convId, me, otherUsername, otherName: other?.name || otherUsername, otherAvatar: other?.avatar || '',
        myName: session?.name || me, myAvatar: session?.avatar || '',
        message: { from: optimistic.from, ownerId: me, isAnonymous: anonNow, text, createdAt: ts, status: 'pending' },
      } }).catch(() => {});
      setMsgs((m) => (m || []).map((x) => (x.id === optimistic.id ? { ...x, pending: true } : x)));
    }
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const saved = await sendMessage(convId, { from: optimistic.from, ownerId: me, isAnonymous: anonNow, text, createdAt: ts, status: 'sent' });
      setMsgs((m) => (m || []).map((x) => (x.id === optimistic.id ? { ...saved, mine: true } : x)));
      // Conversation index for BOTH sides: my latest + their unread counter.
      patchConversation(me, convId, {
        withUsername: otherUsername, withName: other?.name || otherUsername, avatar: other?.avatar || '',
        lastMessage: text, lastFrom: me, lastAt: ts, unreadCount: 0, lastReadAt: ts,
      });
      const theirExisting = await getConversation(otherUsername, convId).catch(() => null);
      patchConversation(otherUsername, convId, {
        withUsername: me, withName: session?.name || me, avatar: session?.avatar || '',
        lastMessage: text, lastFrom: me, lastAt: ts, unreadCount: (theirExisting?.unreadCount || 0) + 1,
      });
      notifyUnreadChanged();
    } catch {
      setMsgs((m) => (m || []).filter((x) => x.id !== optimistic.id));
      setDraft(text);
      persistDraft(text);
    } finally { setSending(false); inputRef.current?.focus(); }
  };

  // Auto-grow the composer up to a cap; beyond it the textarea scrolls internally.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }, [draft]);

  if (!session) {
    return (
      <div className="chat-pane">
        <div className="grid flex-1 place-items-center"><div className="skeleton" style={{ width: '70%', minHeight: 200 }} /></div>
      </div>
    );
  }

  if (!other) {
    return (
      <div className="chat-pane">
        <div className="chat-scroll"><div className="skeleton" style={{ minHeight: 60, width: '55%' }} /><div className="skeleton" style={{ minHeight: 60, width: '45%', marginLeft: 'auto' }} /></div>
      </div>
    );
  }

  const visibleMsgs = msgs ? msgs.slice(-visibleCount) : msgs;
  const hiddenOlderCount = msgs ? Math.max(0, msgs.length - visibleMsgs.length) : 0;

  const lastMineIdx = msgs ? msgs.reduce((acc, m, i) => (m.mine ? i : acc), -1) : -1;
  const statusOf = (m) => {
    if (!m.mine) return null;
    const readAt = theirMeta?.lastReadAt || 0;
    const delAt = theirMeta?.lastDeliveredAt || 0;
    if (readAt && m.createdAt <= readAt) return 'seen';
    if (delAt && m.createdAt <= delAt) return 'delivered';
    return 'sent';
  };
  const lastStatus = lastMineIdx >= 0 ? statusOf(msgs[lastMineIdx]) : null;

  return (
    <div className="chat-pane" ref={paneRef}>
      <div className="chat-head">
        {showBack && (
          <Link href="/messages" className="grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--g100)]" aria-label="Back to message list"><ArrowLeft size={19} /></Link>
        )}
        <Link href={`/profile/${other.username}`} className="flex min-w-0 items-center gap-3">
          <span className="relative">
            <Avatar name={other.name} src={other.avatar} size={42} />
            {onlineNow && <span className="online-dot" aria-hidden="true" />}
          </span>
          <span className="min-w-0 text-left">
            <b className="block truncate text-[15px] text-[var(--ink)] hover:text-[var(--g700)]">{other.name}</b>
            <small className="block truncate text-[12px] text-[var(--ink3)]">
              {typingOther ? <span className="font-bold text-[var(--g700)]">{other.name.split(' ')[0]} is typing…</span>
                : onlineNow ? <span className="font-bold text-[#31a24c]">Active now</span>
                : presence?.lastSeen ? <>Last active {timeAgo(presence.lastSeen)} · @{other.username}</>
                : <>@{other.username}</>}
            </small>
          </span>
        </Link>
      </div>

      <div className="chat-scroll-wrap">
      <div className="chat-scroll" ref={scrollRef} onScroll={onListScroll}>
        {msgs === null ? (
          <div className="grid gap-3">
            <div className="skeleton" style={{ minHeight: 50, width: '55%' }} />
            <div className="skeleton" style={{ minHeight: 50, width: '45%', marginLeft: 'auto' }} />
            <div className="skeleton" style={{ minHeight: 44, width: '35%' }} />
          </div>
        ) : msgs.length === 0 ? (
          <div className="chat-empty">
            <Avatar name={other.name} src={other.avatar} size={84} />
            <b>{other.name}</b>
            <small>You are friends on Merit. · this is the start of the conversation</small>
          </div>
        ) : (
          <div className="chat-scroll-inner">
            {hiddenOlderCount > 0 && (
              <button type="button" className="chat-load-older" onClick={loadOlder}>
                Load older messages ({hiddenOlderCount} more)
              </button>
            )}
            {visibleMsgs.map((m, vi) => {
              const i = msgs.length - visibleMsgs.length + vi;
              const showDate = i === 0 || !sameDay(msgs[i - 1].createdAt || 0, m.createdAt || 0);
              const grouped = i > 0 && msgs[i - 1].mine === m.mine && !showDate;
              return (
                <div key={m.id || i}>
                  {showDate && <div className="chat-date-chip">{new Date(m.createdAt || Date.now()).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}</div>}
                  <div className={`chat-msg ${m.mine ? 'mine' : 'theirs'} ${grouped ? 'grouped' : ''}`} title={m.createdAt ? new Date(m.createdAt).toLocaleString('en-US') : ''}>
                    {m.text}
                  </div>
                  {i === lastMineIdx && <SeenIndicator status={statusOf(m)} at={m.createdAt} otherName={other.name} otherAvatar={other.avatar} />}
                </div>
              );
            })}
            {typingOther && (
              <div className="chat-msg theirs typing-bubble" aria-label={`${other.name} is typing`}>
                <span /><span /><span />
              </div>
            )}
          </div>
        )}
      </div>
      {pendingBelow > 0 && (
        <button type="button" className="chat-jump-latest" onClick={scrollToLatest}>
          ↓ {pendingBelow} new message{pendingBelow > 1 ? 's' : ''}
        </button>
      )}
      </div>

      <form onSubmit={send} className="chat-input-row">
        <textarea
          ref={inputRef}
          value={draft}
          onChange={onDraftChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={`Message ${other.name}...`}
          aria-label="Write a message"
          maxLength={1000}
          rows={1}
        />
        <button type="submit" className="chat-send" disabled={!draft.trim() || sending} aria-label="Send message">
          {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
        </button>
      </form>
    </div>
  );
}
