'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BellOff, CheckCheck } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import Reveal from '@/components/Reveal';
import { ReactionIcon } from '@/components/icons';
import { getNotifications, getPosts, patchNotification } from '@/lib/db';
import { notifyUnreadChanged, timeAgo, useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';
import { SEED_POSTS } from '@/lib/seed';

export default function NotificationsPage() {
  const session = useSession();
  const prefs = usePrefs();
  const [remote, setRemote] = useState(null);
  const [seedNotes, setSeedNotes] = useState([]);
  const [readIds, setReadIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem('deshbook-read-notifs') || '[]'); } catch { return []; }
  });

  useEffect(() => {
    if (!session) return;
    const key = session.id || session.username;
    getNotifications(key).then((ns) => setRemote(ns || [])).catch(() => setRemote([]));
    getPosts().then((posts) => {
      const source = posts && posts.length ? posts : SEED_POSTS;
      const mine = source.filter((p) => p.username === session.username);
      const notes = [];
      mine.forEach((p) => {
        Object.entries(p.reactions || {}).forEach(([who, type]) => {
          if (who !== session.username) notes.push({
            id: `seed-${p.id}-${who}`, type: 'reaction', reaction: type, fromName: who, fromUsername: who,
            postId: p.id, createdAt: p.createdAt, read: false,
          });
        });
        (p.comments || []).forEach((c, i) => notes.push({
          id: `seed-c-${p.id}-${i}`, type: 'comment', fromName: c.authorName, fromUsername: c.username,
          postId: p.id, text: c.text, createdAt: c.createdAt, read: false,
        }));
      });
      setSeedNotes(notes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    });
  }, [session]);

  const all = useMemo(() => {
    const seen = new Set();
    const np = prefs.notifPrefs || {};
    return [...(remote || []), ...seedNotes]
      .filter((n) => {
        if (n.type === 'reaction' && np.reactions === false) return false;
        if (n.type === 'comment' && np.comments === false) return false;
        if (n.type === 'share' && np.shares === false) return false;
        if (n.type === 'post' && np.posts === false) return false;
        if (seen.has(n.id)) return false;
        seen.add(n.id);
        return true;
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [remote, seedNotes, prefs.notifPrefs]);

  const markAllRead = () => {
    const ids = all.map((n) => n.id);
    setReadIds(ids);
    try { localStorage.setItem('deshbook-read-notifs', JSON.stringify(ids)); } catch {}
    // Persist read state so the header dot really disappears everywhere.
    const key = session?.id || session?.username;
    (remote || []).forEach((n) => { if (!n.read) patchNotification(key, n.id, { read: true }); });
    setRemote((rs) => rs.map((n) => ({ ...n, read: true })));
    notifyUnreadChanged();
  };

  const describe = (n) => {
    if (n.type === 'reaction') return `${n.fromName} reacted to your post`;
    if (n.type === 'comment') return `${n.fromName} commented: "${n.text || ''}"`;
    if (n.type === 'reply') return `${n.fromName} replied to your comment: "${n.text || ''}"`;
    if (n.type === 'mention') return `${n.fromName} mentioned you in a comment: "${n.text || ''}"`;
    if (n.type === 'share') return `${n.fromName} shared your post`;
    if (n.type === 'post') return `${n.fromName} published a new post`;
    return n.text || 'New notification';
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="page-title">Notifications</h1>
            <p className="page-sub">{all.length ? `${all.length} updates` : 'All updates will appear here'}</p>
          </div>
          {all.length > 0 && (
            <button type="button" className="chip-btn" onClick={markAllRead}><CheckCheck size={16} /> Mark all read</button>
          )}
        </div>
        {remote === null ? (
          <div className="grid gap-3" aria-label="Loading notifications">
            <div className="skeleton" style={{ minHeight: 72 }} />
            <div className="skeleton" style={{ minHeight: 72 }} />
            <div className="skeleton" style={{ minHeight: 72 }} />
          </div>
        ) : all.length === 0 ? (
          <section className="glass-card text-center">
            <BellOff size={34} className="mx-auto text-[var(--ink3)]" />
            <p className="mt-3 font-bold text-[var(--g900)]">No notifications.</p>
            <p className="mt-1 text-[13.5px] text-[var(--ink3)]">When someone reacts to or comments on your post, it will appear here.</p>
          </section>
        ) : (
          <div className="glass-card p-2! grid gap-1">
            {all.map((n, i) => {
              const unread = !n.read && !readIds.includes(n.id);
              return (
                <Reveal key={n.id} delay={i * 40}>
                  <Link href={n.postId ? `/post/${n.postId}` : '/'} className={`notif-row ${unread ? 'is-unread' : ''}`}>
                    <Avatar name={n.fromName} src={n.avatar} size={42} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14.5px] leading-[1.55] text-[var(--ink2)]">{describe(n)}</span>
                      <small className="text-[12px] text-[var(--ink3)]">{n.createdAt ? timeAgo(n.createdAt) : ''}</small>
                    </span>
                    {n.type === 'reaction' && n.reaction && <ReactionIcon type={n.reaction} size={26} />}
                    {unread && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--cmyk-m)]" aria-label="Unread" />}
                  </Link>
                </Reveal>
              );
            })}
          </div>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
