'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, Clapperboard, Eye, Heart, Megaphone, MessageCircle, Pencil, Pin, Settings as SettingsIcon, Store, Trash2, Users } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import MediaImage from '@/components/MediaImage';
import { deletePost, getNotifications, getPosts, getUsers } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';
import { timeAgo, useSession } from '@/lib/client';
import { formatCount, setPinnedPostId, usePrefs, useSavedPosts } from '@/lib/preferences';
import { InfinityLoader } from '@/components/loaders';

const TABS = ['Overview', 'My Content', 'Insights', 'Audience', 'Activity', 'Saved', 'Settings'];

export default function DashboardPage() {
  const session = useSession();
  const router = useRouter();
  const prefs = usePrefs();
  const savedIds = useSavedPosts();
  const [tab, setTab] = useState('Overview');
  const [posts, setPosts] = useState(null);
  const [users, setUsers] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [search, setSearch] = useState('');
  const [contentTab, setContentTab] = useState('all');

  useEffect(() => { if (session === null) router.replace('/login?next=/dashboard'); }, [session, router]);
  useEffect(() => {
    if (!session?.username) return;
    getPosts().then((ps) => setPosts(ps?.length ? ps : SEED_POSTS)).catch(() => setPosts(SEED_POSTS));
    getUsers().then((remote) => {
      const byName = new Map();
      [...remote].forEach((u) => { if (u?.username) byName.set(u.username.toLowerCase(), u); });
      setUsers([...byName.values()]);
    }).catch(() => {});
    getNotifications(session.username).then((ns) => setNotifs(ns || [])).catch(() => {});
  }, [session?.username]);

  const fmt = (n) => formatCount(n || 0, prefs.numberFormat);
  const mine = useMemo(
    () => (posts || []).filter((p) => !p.isAnonymous && p.username?.toLowerCase() === session?.username?.toLowerCase()),
    [posts, session?.username],
  );
  const myVideos = useMemo(() => mine.filter((p) => Array.isArray(p.videos) && p.videos.length), [mine]);
  const reactionsReceived = useMemo(() => mine.reduce((s, p) => s + Object.values(p.reactions || {}).filter(Boolean).length, 0), [mine]);
  const commentsReceived = useMemo(() => mine.reduce((s, p) => s + (p.commentsCount || p.comments?.length || 0), 0), [mine]);
  const engagement = reactionsReceived + commentsReceived;
  const followerUsers = useMemo(
    () => (session ? users.filter((u) => Array.isArray(u.following) && u.following.includes(session.username)) : []),
    [users, session],
  );
  const savedPosts = useMemo(() => (posts || []).filter((p) => savedIds.includes(p.id)), [posts, savedIds]);
  const filteredContent = useMemo(() => {
    let list = mine;
    if (contentTab === 'reels') list = myVideos;
    const q = search.trim().toLowerCase();
    return q ? list.filter((p) => (p.text || '').toLowerCase().includes(q)) : list;
  }, [mine, myVideos, contentTab, search]);
  const maxReactions = Math.max(1, ...mine.map((p) => Object.values(p.reactions || {}).filter(Boolean).length));

  const removePost = async (id) => {
    if (!window.confirm('Delete this post permanently?')) return;
    await deletePost(id).catch(() => {});
    setPosts((ps) => (ps || []).filter((p) => String(p.id) !== String(id)));
  };

  if (!session || posts === null) {
    return (
      <div className="app-shell"><Sidebar />
        <main className="min-w-0 flex justify-center py-16"><InfinityLoader size={80} /></main>
        <RightPanel />
      </div>
    );
  }

  const metrics = [
    { label: 'Posts', value: fmt(mine.length), icon: MessageCircle },
    { label: 'Followers', value: fmt(followerUsers.length), icon: Users },
    { label: 'Reactions received', value: fmt(reactionsReceived), icon: Heart },
    { label: 'Engagement', value: fmt(engagement), icon: Eye },
  ];

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="dash-head">
          <Avatar name={session.name} src={session.avatar} size={52} />
          <div className="min-w-0">
            <h1 className="page-title">Dashboard</h1>
            <p className="page-sub">Welcome back, {(session.name || '').split(' ')[0]}. Here&apos;s what&apos;s happening with your account.</p>
          </div>
        </div>

        <div className="dash-tabs" role="tablist" aria-label="Dashboard sections">
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={`profile-tab ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>

        {tab === 'Overview' && (
          <>
            <div className="dash-metrics">
              {metrics.map(({ label, value, icon: Icon }) => (
                <div key={label} className="glass-card dash-metric">
                  <span className="dash-metric-icon"><Icon size={18} /></span>
                  <b>{value}</b>
                  <span>{label}</span>
                </div>
              ))}
            </div>
            <div className="dash-actions">
              <Link href="/post/create" className="chip-btn">Create post</Link>
              <Link href="/reels" className="chip-btn"><Clapperboard size={15} /> Reels</Link>
              <Link href="/marketplace/new" className="chip-btn"><Store size={15} /> Create listing</Link>
              <Link href={`/profile/${session.username}`} className="chip-btn"><Pencil size={15} /> Edit profile</Link>
            </div>
            <section className="glass-card">
              <h2 className="dash-h2">Recent content</h2>
              {mine.length === 0 ? (
                <p className="dash-empty">No posts yet. <Link href="/post/create" className="meta-link">Create your first post</Link></p>
              ) : (
                <div className="grid gap-1">
                  {mine.slice(0, 5).map((p) => (
                    <Link key={p.id} href={`/post/${p.id}`} className="dash-content-row">
                      {p.image ? <MediaImage src={p.image} alt="" fill className="dash-thumb" /> : <span className="dash-thumb dash-thumb-empty"><MessageCircle size={18} /></span>}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-[var(--ink)]">{p.text || 'Photo post'}</span>
                        <small>{timeAgo(p.createdAt)} · {fmt(Object.values(p.reactions || {}).filter(Boolean).length)} reactions · {fmt(p.commentsCount || 0)} comments</small>
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
            <section className="glass-card">
              <h2 className="dash-h2">Recent activity</h2>
              {notifs.length === 0 ? <p className="dash-empty">No recent activity yet.</p> : (
                <div className="grid gap-1">
                  {notifs.slice(0, 5).map((n) => (
                    <div key={n.id} className="dash-activity-row">
                      <Megaphone size={16} className="shrink-0 text-[var(--g700)]" />
                      <span className="min-w-0 flex-1 truncate">{n.fromName || 'Someone'} · {n.type}</span>
                      <small>{timeAgo(n.createdAt)}</small>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'My Content' && (
          <section className="glass-card">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h2 className="dash-h2 mb-0 mr-auto">My content</h2>
              <div className="flex gap-1" role="tablist" aria-label="Content type">
                {['all', 'posts', ...(myVideos.length ? ['reels'] : [])].map((t) => (
                  <button key={t} type="button" role="tab" aria-selected={contentTab === t} className={`chip-btn !py-1.5 ${contentTab === t ? 'is-following' : ''}`} onClick={() => setContentTab(t)}>{t === 'all' ? 'All' : t === 'posts' ? 'Posts' : 'Reels'}</button>
                ))}
              </div>
              <input className="field-input !w-auto flex-1 min-w-[160px]" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your content" aria-label="Search your content" />
            </div>
            {filteredContent.length === 0 ? <p className="dash-empty">Nothing here yet.</p> : (
              <div className="grid gap-1">
                {filteredContent.map((p) => (
                  <div key={p.id} className="dash-content-row">
                    {p.image ? <MediaImage src={p.image} alt="" fill className="dash-thumb" /> : <span className="dash-thumb dash-thumb-empty"><MessageCircle size={18} /></span>}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-[var(--ink)]">{p.text || 'Photo post'}</span>
                      <small>{timeAgo(p.createdAt)} · {fmt(Object.values(p.reactions || {}).filter(Boolean).length)} reactions · {fmt(p.commentsCount || 0)} comments</small>
                    </span>
                    <button type="button" className="icon-btn !h-9 !min-w-9" title="Pin to profile" aria-label="Pin to profile" onClick={() => setPinnedPostId(session.username, String(p.id))}><Pin size={15} /></button>
                    <Link href={`/post/${p.id}`} className="chip-btn !py-1.5">View</Link>
                    <button type="button" className="icon-btn !h-9 !min-w-9" title="Delete" aria-label="Delete post" onClick={() => removePost(p.id)}><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'Insights' && (
          <section className="glass-card">
            <h2 className="dash-h2">Insights</h2>
            <p className="page-sub mb-3">Views and reach are not tracked by Merit yet — <b>Not enough data yet</b> for those metrics.</p>
            <div className="dash-metrics">
              {metrics.map(({ label, value, icon: Icon }) => (
                <div key={label} className="glass-card dash-metric"><span className="dash-metric-icon"><Icon size={18} /></span><b>{value}</b><span>{label}</span></div>
              ))}
            </div>
            <h3 className="dash-h3">Reactions by post</h3>
            {mine.length === 0 ? <p className="dash-empty">Not enough data yet. Publish posts to see performance here.</p> : (
              <div className="dash-bars">
                {mine.slice(0, 8).map((p) => {
                  const v = Object.values(p.reactions || {}).filter(Boolean).length;
                  return (
                    <div key={p.id} className="dash-bar-row">
                      <span className="dash-bar-label">{(p.text || 'Photo post').slice(0, 28)}</span>
                      <span className="dash-bar-track"><span className="dash-bar-fill" style={{ width: `${Math.max(4, Math.round((v / maxReactions) * 100))}%` }} /></span>
                      <b>{fmt(v)}</b>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === 'Audience' && (
          <section className="glass-card">
            <h2 className="dash-h2">Followers ({fmt(followerUsers.length)})</h2>
            {followerUsers.length === 0 ? <p className="dash-empty">No followers yet. Share your profile to grow your audience.</p> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {followerUsers.map((u) => (
                  <Link key={u.username} href={`/profile/${u.username}`} className="choice-account-row">
                    <Avatar name={u.name} src={u.avatar} size={42} />
                    <span className="min-w-0"><b className="block truncate">{u.name}</b><small>@{u.username}</small></span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'Activity' && (
          <section className="glass-card">
            <h2 className="dash-h2">Recent activity</h2>
            {notifs.length === 0 ? <p className="dash-empty">No recent activity yet.</p> : (
              <div className="grid gap-1">
                {notifs.map((n) => (
                  <div key={n.id} className="dash-activity-row">
                    <Megaphone size={16} className="shrink-0 text-[var(--g700)]" />
                    <span className="min-w-0 flex-1">{n.fromName || 'Someone'} · {n.type}{n.text ? `: “${n.text}”` : ''}</span>
                    <small>{timeAgo(n.createdAt)}</small>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'Saved' && (
          <section className="glass-card">
            <h2 className="dash-h2">Saved posts</h2>
            {savedPosts.length === 0 ? <p className="dash-empty"><Bookmark size={16} className="inline mr-1" />Nothing saved yet. Tap the bookmark on any post to save it here.</p> : (
              <div className="grid gap-1">
                {savedPosts.map((p) => (
                  <Link key={p.id} href={`/post/${p.id}`} className="dash-content-row">
                    {p.image ? <MediaImage src={p.image} alt="" fill className="dash-thumb" /> : <span className="dash-thumb dash-thumb-empty"><Bookmark size={18} /></span>}
                    <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-[var(--ink)]">{p.text || 'Photo post'}</span><small>{p.authorName} · {timeAgo(p.createdAt)}</small></span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'Settings' && (
          <section className="glass-card">
            <h2 className="dash-h2">Settings</h2>
            <p className="dash-empty">Account, privacy and feed controls.</p>
            <Link href="/settings" className="chip-btn mt-2 inline-flex"><SettingsIcon size={15} /> Open Merit settings</Link>
          </section>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
