'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, Bell, Flame, Target, UserPlus, UsersRound, X } from 'lucide-react';
import Avatar from './Avatar';
import { dismissRec, getAllFriendRequests, getNotifications, getPosts, getRecDismissals, getRecSnapshot, getUsers, pushNotification, saveRecSnapshot, sendFriendRequest } from '@/lib/db';
import { resolveRelationship } from '@/lib/relationship';
import { DISMISS_SUPPRESS_MS, REC_ALGO_VERSION, REC_TTL_MS, reconcileSnapshot, scoreFriendCandidates } from '@/lib/recommendations';
import { SEED_POSTS } from '@/lib/seed';
import { isOnline, timeAgo, toggleFollowing, useFollowing, usePresence, useSession } from '@/lib/client';
import { loadActivityLog, loadProfile } from '@/lib/signals';
import { usePathname } from 'next/navigation';
import { getRailVisibility } from '@/lib/navigationPolicy';

const WEEKLY_TARGET = 10;

function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function computeStreak(activity) {
  const days = new Set(activity.map((a) => dayKey(a.ts)));
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1); // today pending doesn't break streak
  while (days.has(dayKey(cursor.getTime()))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function ActiveRow({ user }) {
  const presence = usePresence(user.username);
  if (!isOnline(presence)) return null;
  return (
    <li>
      <Link href={`/profile/${user.username}`} className="suggest-row !py-1">
        <span className="relative shrink-0">
          <Avatar name={user.name} src={user.avatar} size={30} ring={false} />
          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-green-500" aria-hidden="true" />
        </span>
        <span className="min-w-0"><b className="block truncate text-[13px]">{user.name}</b></span>
      </Link>
    </li>
  );
}

function notifText(n) {
  const from = n.fromName || 'Someone';
  switch (n.type) {
    case 'reaction': return `${from} reacted to your post`;
    case 'comment': return `${from} commented`;
    case 'reply': return `${from} replied to your comment`;
    case 'mention': return `${from} mentioned you`;
    case 'share': return `${from} shared your post`;
    case 'post': return `${from} made a new post`;
    case 'message': return `${from} sent you a message`;
    default: return `${from}: new notification`;
  }
}

export default function RightPanel({ sections } = {}) {
  const pathname = usePathname();
  // When used as the global right rail (no `sections` prop), visibility is
  // owned by the centralized route policy. Embedded widgets that pass
  // `sections` are contextual content, not the rail, and always render.
  const railVisible = sections ? true : getRailVisibility(pathname).showRightRail;
  const show = (k) => !sections || sections.includes(k);
  const session = useSession();
  const following = useFollowing();
  const [users, setUsers] = useState([]);
  const [postsAll, setPostsAll] = useState([]);
  const [recNames, setRecNames] = useState(null);
  const [dismissedRec, setDismissedRec] = useState(() => new Set());
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [allReqsState, setAllReqsState] = useState({});
  const [stats, setStats] = useState({ streak: 0, weekly: 0, badges: [] });

  useEffect(() => {
    if (!railVisible) return;
    getUsers().then((remote) => {
      const byName = new Map();
      (remote || []).forEach((u) => { if (u?.username) byName.set(u.username.toLowerCase(), u); });
      setUsers([...byName.values()]);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!railVisible || !session?.username) return;
    getNotifications(session.username).then((ns) => setRecentNotifs(ns.slice(0, 3))).catch(() => {});
    const activity = loadActivityLog();
    const profile = loadProfile();
    const weekAgo = Date.now() - 7 * 86400000;
    const weeklyActions = activity.filter((a) => a.ts >= weekAgo).length
      + (profile.stats?.comments || 0) * 0 + (profile.stats?.shares || 0);
    getPosts().then((ps) => {
      const posts = ps && ps.length ? ps : SEED_POSTS;
      setPostsAll(posts);
      const mine = posts.filter((p) => !p.isAnonymous && p.username?.toLowerCase() === session.username?.toLowerCase());
      const myReactions = mine.reduce((s, p) => s + Object.values(p.reactions || {}).filter(Boolean).length, 0);
      const badges = [];
      if (mine.length > 0) badges.push('First post');
      if ((profile.stats?.comments || 0) >= 1) badges.push('Commenter');
      if ((profile.stats?.shares || 0) >= 1) badges.push('Sharer');
      if (myReactions >= 5) badges.push('Popular');
      if (computeStreak(activity) >= 3) badges.push('Regular');
      setStats({ streak: computeStreak(activity), weekly: Math.min(WEEKLY_TARGET, weeklyActions + mine.filter((p) => p.createdAt >= weekAgo).length), badges });
    }).catch(() => setStats({ streak: computeStreak(activity), weekly: Math.min(WEEKLY_TARGET, weeklyActions), badges: [] }));
  }, [session?.username]);

  // Persistent friend recommendations: load snapshot first, regenerate
  // only when missing/expired, or incrementally fill free slots.
  useEffect(() => {
    if (!railVisible || !session?.username || !users) return undefined;
    let alive = true;
    (async () => {
      const uid = session.id || session.username;
      const [snap, dismissals, allReqs] = await Promise.all([
        getRecSnapshot(uid, 'friends').catch(() => null),
        getRecDismissals(uid).catch(() => ({})),
        getAllFriendRequests().catch(() => ({})),
      ]);
      setAllReqsState(allReqs || {});
      const now = Date.now();
      const dismissedActive = new Set(
        Object.entries(dismissals?.friends || {}).filter(([, ts]) => now - Number(ts || 0) < DISMISS_SUPPRESS_MS).map(([u]) => u),
      );
      const ranked = scoreFriendCandidates({
        me: session.username, myId: uid, users, posts: postsAll, myFollowing: following, allFriendRequests: allReqs,
      }).filter((r) => !dismissedActive.has(r.username));
      const fresh = snap && snap.expiresAt > now && Array.isArray(snap.items) && snap.items.length;
      const items = fresh ? reconcileSnapshot(snap.items, ranked, 8) : ranked.slice(0, 8);
      const names = items.map((r) => r.username);
      const changed = !snap || !fresh || JSON.stringify((snap.items || []).map((i) => i.username)) !== JSON.stringify(names);
      if (changed) {
        const payload = {
          generatedAt: fresh ? snap.generatedAt : now,
          expiresAt: now + REC_TTL_MS,
          algorithmVersion: REC_ALGO_VERSION,
          items: items.map((r, i) => ({ username: r.username, score: r.score, reason: r.reason, mutual: r.mutual || 0, position: i, status: 'active' })),
        };
        saveRecSnapshot(uid, 'friends', payload).catch(() => {});
        try { localStorage.setItem(`merit-rec-friends-${uid}`, JSON.stringify(names)); } catch {}
      }
      if (alive) { setRecNames(names); setDismissedRec(dismissedActive); }
    })();
    return () => { alive = false; };
  }, [session?.username, session?.id, users, postsAll, following]);

  const dismissSuggestion = (username) => {
    const uid = session?.id || session?.username;
    setDismissedRec((s) => new Set(s).add(username));
    setRecNames((list) => (list || []).filter((n) => n !== username));
    if (uid) dismissRec(uid, 'friends', username).catch(() => {});
  };

  const suggestions = useMemo(() => {
    const byName = new Map((users || []).map((u) => [u.username, u]));
    const ordered = recNames ? recNames.map((n) => byName.get(n)).filter(Boolean) : [];
    const base = ordered.length ? ordered : [...(users || [])]
      .filter((u) => u.username?.toLowerCase() !== session?.username?.toLowerCase() && !following.includes(u.username))
      .sort((a, b) => a.username.localeCompare(b.username));
    return base.filter((u) => !dismissedRec.has(u.username)).slice(0, 4);
  }, [recNames, users, following, session?.username, dismissedRec]);
  const activeCandidates = useMemo(() => (users || []).filter((u) => u.username?.toLowerCase() !== session?.username?.toLowerCase()).slice(0, 6), [users, session?.username]);
  const weeklyPct = Math.round((stats.weekly / WEEKLY_TARGET) * 100);

  if (!railVisible) return null;

  return (
    <aside className="right-panel" aria-label="Suggestions and activity">
      {/* Tiny gamification strip */}
      {show('streak') && (
      <section className="rp-section">
        <div className="flex items-center justify-between text-[12.5px]">
          <span className="flex items-center gap-1 font-bold text-[var(--ink)]"><Flame size={14} className="text-orange-500" /> {stats.streak}-day streak</span>
          <span className="flex items-center gap-1 font-bold text-[var(--ink)]"><Target size={14} className="text-[var(--g700)]" /> Weekly {stats.weekly}/{WEEKLY_TARGET}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#eef2f0]" role="progressbar" aria-valuenow={weeklyPct} aria-valuemin={0} aria-valuemax={100} aria-label="Weekly goal progress">
          <div className="h-full rounded-full bg-[var(--g600)] transition-all duration-500" style={{ width: `${weeklyPct}%` }} />
        </div>
        {stats.badges.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-[var(--g700)]">
            {stats.badges.slice(0, 4).map((b) => (
              <span key={b} className="inline-flex items-center gap-1"><Award size={13} className="text-yellow-600" />{b}</span>
            ))}
          </p>
        )}
      </section>
      )}

      {/* Active now */}
      {show('active') && (
      <section className="rp-section">
        <b className="rp-title"><span className="h-2 w-2 rounded-full bg-green-500 inline-block" aria-hidden="true" /> Active now</b>
        <ul className="mt-1 grid gap-0.5">
          {activeCandidates.map((u) => <ActiveRow key={u.username} user={u} />)}
        </ul>
        <ActiveEmpty candidates={activeCandidates} />
      </section>
      )}

      {/* Recent notifications */}
      {show('notifs') && session && (
        <section className="rp-section">
          <b className="rp-title"><Bell size={14} className="text-[var(--g700)]" /> Recent notifications</b>
          {recentNotifs.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-[var(--ink3)]">No notifications yet.</p>
          ) : (
            <ul className="mt-1 grid gap-0.5">
              {recentNotifs.map((n) => (
                <li key={n.id}>
                  <Link href="/notifications" className="suggest-row !py-1">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-[var(--ink)]">{notifText(n)}</span>
                      <small className="text-[11px] text-[var(--ink3)]">{timeAgo(n.createdAt)}</small>
                    </span>
                    {!n.read && <span className="unread-dot shrink-0" aria-hidden="true" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Friend suggestions */}
      {show('suggestions') && (
      <section className="rp-section">
        <b className="rp-title"><UsersRound size={14} className="text-[var(--g700)]" /> Suggested friends</b>
        <ul className="mt-1 grid gap-0.5">
          {suggestions.map((u) => {
            const rel = resolveRelationship({ session, target: u, myFollowing: following, allFriendRequests: allReqsState });
            const label = rel.primary === 'addFriend' ? 'Add Friend'
              : rel.primary === 'cancelRequest' ? 'Request Sent'
              : rel.primary === 'confirm' ? 'Confirm'
              : rel.primary === 'friends' ? 'Friends'
              : rel.isFollowing ? 'Following' : 'Follow';
            const onAction = () => {
              if (rel.primary === 'addFriend' && session) {
                const tid = u.id || u.username;
                setAllReqsState((prev) => ({
                  ...prev,
                  [tid]: { ...(prev[tid] || {}), [session.username]: { name: session.name, ts: Date.now() } },
                }));
                sendFriendRequest(tid, { username: session.username, name: session.name })
                  .then(() => pushNotification(tid, { type: 'friend_request', fromName: session.name, fromUsername: session.username, createdAt: Date.now() }))
                  .catch(() => {});
              } else if (rel.primary === 'followToggle') {
                toggleFollowing(u.username);
              }
            };
            return (
            <li key={u.username} className="suggest-row !py-1">
              <Avatar name={u.name} src={u.avatar} size={36} ring={false} />
              <span className="min-w-0 flex-1">
                <span className="suggest-name-line">
                  <Link href={`/profile/${u.username}`} className="suggest-name font-bold text-[var(--ink)] hover:underline">{u.name}</Link>
                  <span className="suggest-follow-chunk">
                    <span className="suggest-dot" aria-hidden="true">·</span>
                    <button type="button" className="inline-follow-btn" onClick={onAction} aria-label={`${label} — ${u.name}`}>{label}</button>
                  <button type="button" className="suggest-dismiss-btn" onClick={() => dismissSuggestion(u.username)} aria-label={`Dismiss ${u.name}`}><X size={14} /></button>
                  </span>
                </span>
                <small className="block truncate text-[11.5px] text-[var(--ink3)]">@{u.username}</small>
              </span>
            </li>
            );
          })}
        </ul>
        {suggestions.length === 0 && <p className="mt-1 text-[12.5px] text-[var(--ink3)]">You already follow everyone.</p>}
      </section>
      )}
    </aside>
  );
}

function ActiveEmpty({ candidates }) {
  // Renders nothing when at least one ActiveRow shows; the rows above are
  // presence-gated, so this fallback is only text if nobody is online.
  const [anyOnline, setAnyOnline] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      for (const u of candidates) {
        try {
          const { getPresence } = await import('@/lib/db');
          const p = await getPresence(u.username);
          if (alive && isOnline(p)) { setAnyOnline(true); return; }
        } catch {}
      }
      if (alive) setAnyOnline(false);
    })();
    return () => { alive = false; };
  }, [candidates]);
  if (anyOnline) return null;
  return <p className="mt-1 text-[12.5px] text-[var(--ink3)]">Nobody is online right now.</p>;
}
