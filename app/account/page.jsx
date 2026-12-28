'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity, ArrowLeftRight, BarChart3, Bookmark, CheckCircle2, Clock,
  Download, Eye, Heart, LogOut, MessageCircle, Plus, ShieldCheck, Sparkles, Trash2, Users,
} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import PostCard from '@/components/PostCard';
import { ReactionIcon } from '@/components/icons';
import { getPosts, getUsers } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';
import {
  getSavedAccounts, isAnonymousSession, removeSavedAccount, setSession,
  switchSavedAccount, timeAgo, useFollowing, useSession,
} from '@/lib/client';
import { formatCount, usePrefs, useSavedPosts } from '@/lib/preferences';
import {
  clearActivityLog, getSeenCount, getTopTopics, loadActivityLog, loadProfile,
} from '@/lib/signals';
import { signOutFirebase } from '@/lib/auth';

const TABS = [
  { id: 'overview', label: 'Insights', icon: BarChart3 },
  { id: 'saved', label: 'Saved', icon: Bookmark },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'accounts', label: 'Accounts & data', icon: ArrowLeftRight },
];

function AccountCenterContent() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const prefs = usePrefs();
  const following = useFollowing();
  const savedIds = useSavedPosts();
  const fmt = (n) => formatCount(n, prefs.numberFormat);

  const initialTab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'overview';
  const [tab, setTab] = useState(initialTab);
  const [posts, setPosts] = useState([]);
  const [userDoc, setUserDoc] = useState(null);
  const [activity, setActivity] = useState([]);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [topTopics, setTopTopics] = useState([]);
  const [profileSignals, setProfileSignals] = useState(null);
  const [seenCount, setSeenCount] = useState(0);
  const [exportDone, setExportDone] = useState(false);

  useEffect(() => {
    const t = params.get('tab');
    if (t && TABS.some((x) => x.id === t)) setTab(t);
  }, [params]);

  useEffect(() => {
    if (!session) return;
    setActivity(loadActivityLog());
    setSavedAccounts(getSavedAccounts());
    setTopTopics(getTopTopics(8));
    setProfileSignals(loadProfile());
    setSeenCount(getSeenCount());
    Promise.all([getPosts().catch(() => null), getUsers().catch(() => [])]).then(([ps, us]) => {
      setPosts(ps && ps.length ? ps : SEED_POSTS);
      const found = (us || []).find((u) => u.id === session.id || u.username === session.username);
      if (found) setUserDoc(found);
    });
  }, [session]);

  const myPosts = useMemo(
    () => posts.filter((p) => session && !p.isAnonymous && p.username?.toLowerCase() === session.username?.toLowerCase()),
    [posts, session],
  );

  const stats = useMemo(() => {
    let reactions = 0;
    let comments = 0;
    let shares = 0;
    myPosts.forEach((p) => {
      reactions += Object.values(p.reactions || {}).filter(Boolean).length;
      comments += Math.max(p.comments?.length || 0, p.commentsCount || 0);
      shares += p.shares || 0;
    });
    return { posts: myPosts.length, reactions, comments, shares };
  }, [myPosts]);

  const savedPostsList = useMemo(
    () => posts.filter((p) => savedIds.includes(String(p.id))),
    [posts, savedIds],
  );

  const activeHours = profileSignals?.hours || Array(24).fill(0);
  const maxHour = Math.max(...activeHours, 1);

  const exportMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        name: session?.name,
        username: session?.username,
        email: session?.email || userDoc?.email || '',
        phone: session?.phone || userDoc?.phone || '',
        bio: userDoc?.bio || '',
        joinedAt: userDoc?.createdAt ? new Date(userDoc.createdAt).toISOString() : '',
      },
      following,
      savedPostIds: savedIds,
      myPosts,
      interestProfile: profileSignals,
      activityLog: activity,
      preferences: prefs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `deshbook-data-${session?.username || 'account'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportDone(true);
    setTimeout(() => setExportDone(false), 3000);
  };

  if (!session) {
    return (
      <main className="single-col">
        <section className="glass-card text-center">
          <ShieldCheck size={36} className="mx-auto text-[var(--g700)]" />
          <h1 className="mt-2 text-[20px] font-extrabold text-[var(--g900)]">Log in to view Account Center</h1>
          <Link href="/login?next=/account" className="primary-btn mt-4">Log in</Link>
        </section>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        {/* Account Identity Header Card */}
        <section className="glass-card mb-4">
          <div className="flex flex-wrap items-center gap-3.5">
            <Avatar name={session.name} src={session.avatar} size={62} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[22px] font-extrabold text-[var(--g900)]">{session.name}</h1>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--g100)] px-2.5 py-0.5 text-[11.5px] font-bold text-[var(--g700)]">
                  <CheckCircle2 size={13} /> Active account
                </span>
              </div>
              <p className="text-[13.5px] text-[var(--ink3)]">
                @{session.username}
                {(userDoc?.email || session.email) ? ` · ${userDoc?.email || session.email}` : ''}
                {isAnonymousSession(session) ? ' ·  · Anonymous mode on' : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/profile/${session.username}`} className="chip-btn">View profile</Link>
              <Link href="/settings" className="primary-btn">Settings</Link>
            </div>
          </div>
          <p className="mt-3 border-t border-[var(--line)] pt-2.5 text-[13px] text-[var(--ink3)]">
            This is your personal <b>Account Center</b>. Find your insights, saved posts, activity, account switcher and data export here. For your public timeline use <b>Profile</b> and for privacy/feed controls use <b>Settings</b> .
          </p>
        </section>

        {/* Tabs */}
        <div className="feed-tabs mb-4" role="tablist" aria-label="Account Center sections">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`feed-tab flex items-center justify-center gap-1.5 ${tab === id ? 'is-active' : ''}`}
              onClick={() => setTab(id)}
            >
              <Icon size={15} /> <span className="max-[520px]:text-[12px]">{label}</span>
            </button>
          ))}
        </div>

        {/* Tab: Overview / Insights */}
        {tab === 'overview' && (
          <div className="grid gap-4">
            <div className="mobile-only-widgets">
              <RightPanel sections={['streak']} />
            </div>
            <section className="glass-card">
              <h2 className="mb-3 flex items-center gap-2 text-[17px] font-extrabold text-[var(--g900)]">
                <Sparkles size={18} className="text-[var(--cmyk-m)]" /> Your personal insights
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: 'Total posts', value: fmt(stats.posts), icon: BarChart3 },
                  { label: 'Reactions received', value: fmt(stats.reactions), icon: Heart },
                  { label: 'Comments received', value: fmt(stats.comments), icon: MessageCircle },
                  { label: 'Shares received', value: fmt(stats.shares), icon: ArrowLeftRight },
                  { label: 'Following', value: fmt(following.length), icon: Users },
                  { label: 'Posts seen', value: fmt(seenCount), icon: Eye },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="stat-tile">
                      <Icon size={17} className="text-[var(--g700)]" />
                      <b className="text-[22px] font-extrabold text-[var(--g900)]">{s.value}</b>
                      <small className="text-[12px] font-semibold text-[var(--ink3)]">{s.label}</small>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="glass-card">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[16px] font-extrabold text-[var(--g900)]">Topics the algorithm has learned about you</h2>
                <Link href="/settings?tab=feed" className="text-[12.5px] font-bold text-[var(--g700)] hover:underline">Control →</Link>
              </div>
              {topTopics.length === 0 ? (
                <p className="text-[13.5px] text-[var(--ink3)]">Not enough data yet. Read posts, react and comment. Your interests will appear here.</p>
              ) : (
                <div className="grid gap-2">
                  {topTopics.map(([topic, weight]) => {
                    const pct = Math.min(100, Math.round((weight / Math.max(topTopics[0][1], 1)) * 100));
                    return (
                      <div key={topic} className="flex items-center gap-3">
                        <span className="w-28 truncate text-[13.5px] font-bold text-[var(--ink2)]">{topic}</span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--g100)]">
                          <div className="h-full rounded-full bg-gradient-to-r from-[var(--cmyk-c)] to-[var(--g600)]" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="w-10 text-right text-[12px] font-bold text-[var(--ink3)]">{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="glass-card">
              <h2 className="mb-3 flex items-center gap-2 text-[16px] font-extrabold text-[var(--g900)]">
                <Clock size={17} className="text-[var(--cmyk-c)]" /> Your active times (24 hours)
              </h2>
              <div className="flex h-24 items-end gap-1" aria-label="Activity over 24 hours">
                {activeHours.map((val, hr) => {
                  const pct = Math.max(6, Math.round((val / maxHour) * 100));
                  return (
                    <div key={hr} className="flex flex-1 flex-col items-center gap-1" title={`${hr}:00, ${Math.round(val)} Activity`}>
                      <div className="w-full rounded-t bg-[var(--g600)] opacity-85 transition-all" style={{ height: `${pct}%`, opacity: val ? 0.9 : 0.18 }} />
                      {hr % 6 === 0 && <small className="text-[10px] font-bold text-[var(--ink3)]">{hr}</small>}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* Tab: Saved Posts */}
        {tab === 'saved' && (
          <div>
            {savedPostsList.length === 0 ? (
              <section className="glass-card text-center">
                <Bookmark size={34} className="mx-auto text-[var(--ink3)]" />
                <p className="mt-2 font-bold text-[var(--g900)]">No saved posts yet</p>
                <p className="mt-1 text-[13.5px] text-[var(--ink3)]">From any post’s <b>⋯</b> menu, tap "Save post" and it will be kept here.</p>
                <Link href="/" className="primary-btn mt-4">Go to newsfeed</Link>
              </section>
            ) : (
              savedPostsList.map((p, i) => <PostCard key={p.id} post={p} index={i} />)
            )}
          </div>
        )}

        {/* Tab: Activity History */}
        {tab === 'activity' && (
          <section className="glass-card">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[var(--g900)]">Recent activity</h2>
              {activity.length > 0 && (
                <button
                  type="button"
                  className="chip-btn !py-1.5 !text-[12.5px]"
                  onClick={() => { clearActivityLog(); setActivity([]); }}
                >
                  <Trash2 size={14} /> Clear log
                </button>
              )}
            </div>
            {activity.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-[var(--ink3)]">No recent activity.</p>
            ) : (
              <ul className="grid gap-1.5">
                {activity.map((item) => (
                  <li key={item.id}>
                    <Link href={item.postId ? `/post/${item.postId}` : '/'} className="notif-row">
                      <span className="mt-0.5 shrink-0">
                        {item.type === 'reaction' ? (
                          <ReactionIcon type={item.reaction || 'like'} size={24} />
                        ) : item.type === 'comment' ? (
                          <MessageCircle size={20} className="text-[var(--g700)]" />
                        ) : (
                          <ArrowLeftRight size={20} className="text-[var(--cmyk-c)]" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <b className="block text-[14px] text-[var(--ink)]">
                          {item.type === 'reaction' && `You reacted to @${item.author || 'a post'}`}
                          {item.type === 'comment' && `You commented: "${item.text}"`}
                          {item.type === 'share' && `You shared a post by @${item.author || 'someone'}`}
                        </b>
                        <small className="text-[12px] text-[var(--ink3)]">{timeAgo(item.ts)}</small>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Tab: Accounts Switcher & Export */}
        {tab === 'accounts' && (
          <div className="grid gap-4">
            <section className="glass-card">
              <h2 className="mb-3 text-[17px] font-extrabold text-[var(--g900)]">Accounts saved on this device</h2>
              <div className="grid gap-2">
                {savedAccounts.map((acc) => {
                  const isCurrent = acc.username?.toLowerCase() === session.username?.toLowerCase();
                  return (
                    <div key={acc.username} className="choice-account-row">
                      <Avatar name={acc.name} src={acc.avatar} size={42} />
                      <div className="min-w-0 flex-1">
                        <b className="block truncate text-[15px] text-[var(--ink)]">{acc.name}</b>
                        <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{acc.username}</small>
                      </div>
                      {isCurrent ? (
                        <span className="rounded-full bg-[var(--g100)] px-3 py-1 text-[12px] font-bold text-[var(--g700)]">Current</span>
                      ) : (
                        <>
                          <button type="button" className="chip-btn !py-1.5 !text-[12.5px]" onClick={() => { switchSavedAccount(acc.username); router.refresh(); }}>
                            Switch
                          </button>
                          <button
                            type="button"
                            className="post-hide-btn opacity-100!"
                            title="Remove from list"
                            onClick={() => setSavedAccounts(removeSavedAccount(acc.username))}
                          >
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/login" className="chip-btn"><Plus size={15} /> Add another account</Link>
                <button type="button" className="chip-btn text-[var(--cmyk-m)]!" onClick={() => { signOutFirebase(); setSession(null); router.push('/login'); }}>
                  <LogOut size={15} /> Log out of this account
                </button>
              </div>
            </section>

            <section id="export" className="glass-card">
              <h2 className="text-[17px] font-extrabold text-[var(--g900)]">Download my data</h2>
              <p className="mt-1 text-[13.5px] leading-relaxed text-[var(--ink3)]">
                Download your profile information, posts, following list, saved posts, activity log and algorithm preferences in a JSON file.
              </p>
              {exportDone && <p className="form-ok mt-3">Your data file download has started!</p>}
              <button type="button" className="primary-btn mt-3" onClick={exportMyData}>
                <Download size={16} /> Download JSON file
              </button>
            </section>
          </div>
        )}
      </main>
      <RightPanel />
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<main className="single-col"><div className="skeleton" style={{ minHeight: 280 }} /></main>}>
      <AccountCenterContent />
    </Suspense>
  );
}
