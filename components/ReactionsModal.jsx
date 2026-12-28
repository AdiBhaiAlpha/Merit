'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { UserCheck, UserPlus, X } from 'lucide-react';
import Avatar from './Avatar';
import { REACTIONS, ReactionIcon, enNum } from './icons';
import { getUsers } from '@/lib/db';
import { ANONYMOUS_NAME, toggleFollowing, useFollowing, useSession } from '@/lib/client';

let cachedUsers = null;
let cacheAt = 0;

async function loadAllUsers() {
  if (cachedUsers && Date.now() - cacheAt < 60000) return cachedUsers;
  const remote = await getUsers().catch(() => []);
  const byName = new Map();
  (remote || []).forEach((u) => {
    if (u?.username) byName.set(u.username.toLowerCase(), u);
  });
  cachedUsers = [...byName.values()];
  cacheAt = Date.now();
  return cachedUsers;
}

export default function ReactionsModal({ open, onClose, reactions = {}, formatCount }) {
  const session = useSession();
  const following = useFollowing();
  const [activeTab, setActiveTab] = useState('all');
  const [users, setUsers] = useState(cachedUsers || []);

  const fmt = (n) => (formatCount ? formatCount(n) : enNum(n));

  useEffect(() => {
    if (!open) return;
    setActiveTab('all');
    loadAllUsers().then(setUsers).catch(() => {});
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    // Hard scroll lock: fix the body in place so the feed behind the
    // full-page list cannot scroll (works on mobile browsers too).
    const scrollY = window.scrollY;
    const { body } = document;
    const prev = { overflow: body.style.overflow, position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width };
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    return () => {
      document.removeEventListener('keydown', onKey);
      Object.assign(body.style, prev);
      window.scrollTo(0, scrollY);
    };
  }, [open, onClose]);

  const userMap = useMemo(() => {
    const m = new Map();
    (users || []).forEach((u) => {
      if (u?.username) m.set(u.username.toLowerCase(), u);
    });
    if (session?.username) m.set(session.username.toLowerCase(), session);
    return m;
  }, [users, session]);

  const entries = useMemo(() => {
    return Object.entries(reactions || {})
      .filter(([, type]) => Boolean(type))
      .map(([key, type]) => {
        const isAnon = key === 'anonymous' || String(key).startsWith('anon-');
        const profile = !isAnon ? userMap.get(String(key).toLowerCase()) : null;
        return {
          key,
          type,
          isAnon,
          isMe: Boolean(session?.username && !isAnon && key.toLowerCase() === session.username.toLowerCase()),
          username: isAnon ? 'anonymous' : (profile?.username || key),
          name: isAnon ? ANONYMOUS_NAME : (profile?.name || key),
          avatar: isAnon ? '' : (profile?.avatar || ''),
        };
      })
      .sort((a, b) => (a.isMe ? -1 : b.isMe ? 1 : a.name.localeCompare(b.name)));
  }, [reactions, userMap, session]);

  const tabCounts = useMemo(() => {
    const c = {};
    entries.forEach((e) => { c[e.type] = (c[e.type] || 0) + 1; });
    return Object.entries(c).sort((a, b) => b[1] - a[1]);
  }, [entries]);

  const filtered = activeTab === 'all' ? entries : entries.filter((e) => e.type === activeTab);

  if (!open) return null;

  return (
    <div className="content-overlay" role="dialog" aria-modal="true" aria-label="Reactions list" onClick={onClose}>
      <div className="reactions-modal" onClick={(e) => e.stopPropagation()}>
        <div className="reactions-modal-head">
          <div className="reactions-tabs" role="tablist" aria-label="Reaction types">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              className={`react-tab ${activeTab === 'all' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('all')}
            >
              All <span className="react-tab-num">{fmt(entries.length)}</span>
            </button>
            {tabCounts.map(([type, count]) => {
              const meta = REACTIONS.find((r) => r.type === type);
              const isActive = activeTab === type;
              return (
                <button
                  key={type}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`react-tab ${isActive ? 'is-active' : ''}`}
                  style={isActive ? { color: meta?.color, borderBottomColor: meta?.color } : undefined}
                  onClick={() => setActiveTab(type)}
                  title={meta?.label || type}
                >
                  <ReactionIcon type={type} size={20} />
                  <span className="react-tab-num">{fmt(count)}</span>
                </button>
              );
            })}
          </div>
          <button type="button" className="content-close static!" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <ul className="reactions-modal-list">
          {filtered.length === 0 ? (
            <li className="py-10 text-center text-[14px] font-semibold text-[var(--ink3)]">Nobody has reacted with this yet.</li>
          ) : (
            filtered.map((item) => {
              const isFollowing = !item.isAnon && following.includes(item.username);
              return (
                <li key={item.key} className="reactor-row">
                  <div className="relative shrink-0">
                    <Avatar name={item.name} src={item.avatar} size={44} />
                    <span className="reactor-badge" aria-hidden="true">
                      <ReactionIcon type={item.type} size={18} />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    {item.isAnon ? (
                      <span className="block truncate text-[15px] font-bold text-[var(--ink)]">{item.name}</span>
                    ) : (
                      <Link href={`/profile/${item.username}`} className="block truncate text-[15px] font-bold text-[var(--ink)] hover:text-[var(--g700)]" onClick={onClose}>
                        {item.name} {item.isMe && <span className="ml-1 rounded-full bg-[var(--g100)] px-2 py-0.5 text-[11px] font-bold text-[var(--g700)]">You</span>}
                      </Link>
                    )}
                    <small className="block truncate text-[12.5px] text-[var(--ink3)]">
                      {item.isAnon ? 'Anonymous identity' : `@${item.username}`} · {REACTIONS.find((r) => r.type === item.type)?.label || item.type}
                    </small>
                  </div>
                  {!item.isAnon && !item.isMe && (
                    <button
                      type="button"
                      className={`follow-btn shrink-0 !px-3 !py-1.5 !text-[12.5px] ${isFollowing ? 'is-following' : ''}`}
                      onClick={() => toggleFollowing(item.username)}
                      aria-pressed={isFollowing}
                    >
                      {isFollowing ? <><UserCheck size={14} /> Following</> : <><UserPlus size={14} /> Follow</>}
                    </button>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
