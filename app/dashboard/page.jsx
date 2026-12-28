'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clapperboard, Heart, MessageCircle, Users } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { deletePost, getNotifications, getPosts, getReels, getUsers } from '@/lib/db';
import { timeAgo, useSession } from '@/lib/client';
import { formatCount, setPinnedPostId, usePrefs, useSavedPosts } from '@/lib/preferences';
import { loadActivityLog } from '@/lib/signals';
import { InfinityLoader } from '@/components/loaders';
import { DASHBOARD_SECTIONS, DashboardHeader, DashboardNavigation } from '@/components/dashboard/DashboardUI';
import DashboardOverview from '@/components/dashboard/DashboardOverview';
import DashboardContent from '@/components/dashboard/DashboardContent';
import {
  DashboardActivity, DashboardAudience, DashboardEngagement, DashboardInsights, DashboardSaved,
  DashboardSettings, DashboardTools,
} from '@/components/dashboard/DashboardSections';

const PERIODS = { '7': 7, '28': 28, '90': 90 };

function timestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(value || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function interactionTotals(posts) {
  return posts.reduce((total, post) => ({
    reactions: total.reactions + Object.values(post.reactions || {}).filter(Boolean).length,
    comments: total.comments + Number(post.commentsCount || post.comments?.length || 0),
    shares: total.shares + Number(post.shares || 0),
  }), { reactions: 0, comments: 0, shares: 0 });
}

function makePublishingSeries(posts, days) {
  const now = Date.now();
  const periodMs = days * 86400000;
  const start = now - periodMs;
  const buckets = Array.from({ length: 7 }, (_, index) => ({
    key: `${days}-${index}`,
    start: start + (periodMs * index) / 7,
    end: start + (periodMs * (index + 1)) / 7,
    value: 0,
  }));
  posts.forEach((post) => {
    const created = timestamp(post.createdAt);
    const bucket = buckets.find((item) => created >= item.start && created <= item.end);
    if (bucket) bucket.value += 1;
  });
  return buckets.map((item) => ({
    ...item,
    label: days === 7
      ? new Date(item.start).toLocaleDateString(undefined, { weekday: 'short' })
      : new Date(item.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
  }));
}

export default function DashboardPage() {
  const session = useSession();
  const router = useRouter();
  const prefs = usePrefs();
  const savedIds = useSavedPosts();
  const [section, setSection] = useState('overview');
  const [range, setRange] = useState('28');
  const [sessionChecked, setSessionChecked] = useState(false);
  const [posts, setPosts] = useState(null);
  const [users, setUsers] = useState(null);
  const [reels, setReels] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  const readDashboardUrl = () => {
    const params = new URLSearchParams(window.location.search);
    const requestedSection = params.get('section') || 'overview';
    const requestedRange = params.get('period') || '28';
    setSection(DASHBOARD_SECTIONS.some((item) => item.id === requestedSection) ? requestedSection : 'overview');
    setRange(PERIODS[requestedRange] ? requestedRange : '28');
  };

  const updateDashboardUrl = (nextSection, nextRange) => {
    setSection(nextSection);
    setRange(nextRange);
    const params = new URLSearchParams(window.location.search);
    if (nextSection === 'overview') params.delete('section');
    else params.set('section', nextSection);
    if (nextRange === '28') params.delete('period');
    else params.set('period', nextRange);
    const query = params.toString();
    window.history.pushState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  };

  useEffect(() => {
    readDashboardUrl();
    window.addEventListener('popstate', readDashboardUrl);
    return () => window.removeEventListener('popstate', readDashboardUrl);
  }, []);

  useEffect(() => { setSessionChecked(true); }, []);

  useEffect(() => {
    if (sessionChecked && session === null) router.replace('/login?next=/dashboard');
  }, [sessionChecked, session, router]);

  useEffect(() => {
    if (!session?.username) return undefined;
    let alive = true;
    setPosts(null);
    setUsers(null);
    setReels(null);
    setNotifications(null);
    setLoadError('');
    Promise.allSettled([
      getPosts(),
      getUsers(),
      getReels(),
      getNotifications(session.username),
    ]).then(([postResult, userResult, reelResult, notificationResult]) => {
      if (!alive) return;
      const failures = [postResult, userResult, reelResult, notificationResult].filter((result) => result.status === 'rejected').length;
      setLoadError(failures ? 'Some dashboard data could not be loaded. Try again later.' : '');
      setPosts(postResult.status === 'fulfilled' && Array.isArray(postResult.value) ? postResult.value.filter((post) => !String(post.id || '').startsWith('seed-')) : []);
      setUsers(userResult.status === 'fulfilled' && Array.isArray(userResult.value) ? userResult.value : []);
      setReels(reelResult.status === 'fulfilled' && Array.isArray(reelResult.value) ? reelResult.value : []);
      setNotifications(notificationResult.status === 'fulfilled' && Array.isArray(notificationResult.value) ? notificationResult.value : []);
      setActivity(loadActivityLog());
    });
    return () => { alive = false; };
  }, [session?.username]);

  const format = (value) => formatCount(value || 0, prefs.numberFormat);
  const rangeDays = PERIODS[range] || 28;
  const rangeStart = Date.now() - rangeDays * 86400000;
  const mine = useMemo(() => (posts || []).filter((post) => (
    !post.isAnonymous && post.username?.toLowerCase() === session?.username?.toLowerCase()
  )), [posts, session?.username]);
  const periodPosts = useMemo(() => mine.filter((post) => {
    const createdAt = timestamp(post.createdAt);
    return createdAt >= rangeStart && createdAt <= Date.now();
  }), [mine, rangeStart]);
  const myReels = useMemo(() => (reels || []).filter((reel) => (
    reel.ownerUsername?.toLowerCase() === session?.username?.toLowerCase()
    || (session?.id && reel.ownerId === session.id)
  )), [reels, session?.id, session?.username]);
  const periodReels = useMemo(() => myReels.filter((reel) => {
    const createdAt = timestamp(reel.createdAt);
    return createdAt >= rangeStart && createdAt <= Date.now();
  }), [myReels, rangeStart]);
  const followers = useMemo(() => (users || []).filter((user) => (
    Array.isArray(user.following) && user.following.some((name) => name?.toLowerCase() === session?.username?.toLowerCase())
  )), [users, session?.username]);
  const savedPosts = useMemo(() => (posts || []).filter((post) => savedIds.includes(String(post.id))), [posts, savedIds]);
  const savedReels = useMemo(() => (reels || []).filter((reel) => savedIds.includes(String(reel.videoId))), [reels, savedIds]);
  const totals = useMemo(() => interactionTotals(periodPosts), [periodPosts]);
  const series = useMemo(() => makePublishingSeries(periodPosts, rangeDays), [periodPosts, rangeDays]);
  const metrics = [
    { label: `Posts · last ${rangeDays} days`, value: format(periodPosts.length), detail: 'Based on post creation dates', icon: MessageCircle, tone: 'green' },
    { label: 'Current followers', value: format(followers.length), detail: 'Current total; growth history not tracked', icon: Users, tone: 'blue' },
    { label: 'Post interactions', value: format(totals.reactions + totals.comments + totals.shares), detail: 'Lifetime reactions, comments and shares', icon: Heart, tone: 'pink' },
    { label: 'Reels · last period', value: format(periodReels.length), detail: 'Based on Reel creation dates', icon: Clapperboard, tone: 'purple' },
  ];

  const openContent = (href) => router.push(href);
  const removePost = async (id) => {
    if (!window.confirm('Delete this post permanently?')) return;
    setActionError('');
    const deleted = await deletePost(id);
    if (!deleted) {
      setActionError('Could not delete that post. Please try again.');
      return;
    }
    setPosts((current) => (current || []).filter((post) => String(post.id) !== String(id)));
  };
  const pinPost = (id) => {
    if (!session?.username) return;
    setPinnedPostId(session.username, String(id));
  };

  if (session === null) return null;
  if (!session || posts === null || users === null || reels === null || notifications === null) {
    return <div className="app-shell"><Sidebar /><main className="dashboard-main dashboard-loading"><InfinityLoader size={72} /><span>Loading your dashboard…</span></main></div>;
  }

  return (
    <div className="app-shell dashboard-app-shell">
      <Sidebar />
      <div className="dashboard-workspace">
        <DashboardNavigation active={section} onChange={(nextSection) => updateDashboardUrl(nextSection, range)} />
        <main className="dashboard-main">
          <DashboardHeader session={session} range={range} onRangeChange={(nextRange) => updateDashboardUrl(section, nextRange)} />
          {actionError && <p className="dashboard-error" role="alert">{actionError}</p>}
          {loadError && <p className="dashboard-warning" role="status">{loadError}</p>}
          {section === 'overview' && (
            <DashboardOverview
              metrics={metrics}
              series={series}
              posts={periodPosts}
              notifications={notifications}
              formatCount={format}
              timeAgo={timeAgo}
              onSectionChange={(nextSection) => updateDashboardUrl(nextSection, range)}
              username={session.username}
            />
          )}
          {section === 'content' && <DashboardContent posts={mine} reels={myReels} formatCount={format} onDeletePost={removePost} onPinPost={pinPost} />}
          {section === 'insights' && <DashboardInsights posts={periodPosts} reels={periodReels} metrics={metrics.slice(0, 3)} formatCount={format} onOpenContent={openContent} />}
          {section === 'audience' && <DashboardAudience followers={followers} formatCount={format} />}
          {section === 'engagement' && <DashboardEngagement notifications={notifications} timeAgo={timeAgo} formatCount={format} />}
          {section === 'activity' && <DashboardActivity entries={activity} notifications={notifications} timeAgo={timeAgo} />}
          {section === 'saved' && <DashboardSaved posts={savedPosts} reels={savedReels} formatCount={format} timeAgo={timeAgo} />}
          {section === 'tools' && <DashboardTools username={session.username} />}
          {section === 'settings' && <DashboardSettings />}
        </main>
      </div>
    </div>
  );
}
