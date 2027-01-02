'use client';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, UserCheck, UserPlus, UsersRound, X } from 'lucide-react';
import Avatar from '@/components/Avatar';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Composer from '@/components/Composer';
import PostCard from '@/components/PostCard';
import { InfinityLoader } from '@/components/loaders';
import { dismissRec, getPosts, getUsers, invalidateCache, saveRecSnapshot } from '@/lib/db';
import { getCachedPosts, putCachedPosts } from '@/lib/offline/db';
import { SEED_POSTS } from '@/lib/seed';
import { getSession, toggleFollowing, useFollowing, useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';
import {
  bumpRefreshMeta,
  loadFeedMeta,
  loadProfile,
  loadSeenPosts,
  mergeRemoteProfile,
  recordSignal,
} from '@/lib/signals';
import { explainPost, postCategories, rankFollowing, rankForYou } from '@/lib/recommender';

export default function Home() {
  const [posts, setPosts] = useState(null);
  const [tab, setTab] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [offlineFeed, setOfflineFeed] = useState(false);
  const [pullDy, setPullDy] = useState(0);
  // Frozen snapshot per load / refresh / tab switch so feed never jumps while scrolling.
  const [snapshot, setSnapshot] = useState(null);
  const following = useFollowing();
  const session = useSession();
  const prefs = usePrefs();
  const inflight = useRef(false);
  const pullDyRef = useRef(0);
  useEffect(() => { pullDyRef.current = pullDy; }, [pullDy]);
  const mergedForUser = useRef('');
  const didInitialLoad = useRef(false);

  const loadFeed = useCallback(async ({ isManualRefresh = false } = {}) => {
    if (isManualRefresh) invalidateCache(['posts', 'users']);
    try { localStorage.removeItem(`merit-rec-posts-${username || 'guest'}`); } catch {}
    if (inflight.current) return;
    inflight.current = true;
    try {
      const currentSession = getSession();
      const username = currentSession?.username || '';
      const profile = username
        ? await mergeRemoteProfile(username).catch(() => loadProfile())
        : loadProfile();
      if (username) mergedForUser.current = username;

      const remote = await getPosts().catch(() => null);
      const usersList = await getUsers().catch(() => []);
      const usersByName = {};
      (usersList || []).forEach((u) => { if (u?.username) usersByName[String(u.username).toLowerCase()] = u; });
      const cachedPosts = remote && remote.length ? null : await getCachedPosts(username).catch(() => []);
      const source = remote && remote.length ? remote : cachedPosts && cachedPosts.length ? cachedPosts : SEED_POSTS;
      setOfflineFeed(Boolean(!remote?.length && cachedPosts?.length));
      const seenPosts = loadSeenPosts();
      const meta = loadFeedMeta();

      // Always advance refreshSeed on every page load or manual refresh
      // so the feed rotates unseen/viral/discovery posts right to the top!
      const refreshSeed = meta.refreshCount + 1;

      setSnapshot({
        profile,
        seenPosts,
        refreshSeed,
        lastTopIds: meta.lastTopIds || [],
        usersByName,
        now: Date.now(),
      });
      setPosts(source);
      if (remote && remote.length) putCachedPosts(source, username).catch(() => {});

      // Compute the top IDs that will be rendered so the NEXT refresh knows
      // to rotate them out of slot #1.
      const nextRanked = rankForYou(source, profile, following, Date.now(), {
        seenPosts,
        refreshSeed,
        lastTopIds: meta.lastTopIds || [],
        feedMode: prefs.feedMode,
        exploreRatio: prefs.exploreRatio,
        mutedAuthors: prefs.mutedAuthors,
        currentUsername: username,
        usersByName,
      });
      bumpRefreshMeta(nextRanked.slice(0, 3).map((p) => String(p.id)));
    } finally {
      inflight.current = false;
    }
  }, [following, prefs.feedMode, prefs.exploreRatio, prefs.mutedAuthors]);

  useEffect(() => {
    if (didInitialLoad.current) return;
    didInitialLoad.current = true;
    recordSignal('session', {});
    loadFeed({ isManualRefresh: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Once session hydrates after mount, merge remote interest profile if needed.
  useEffect(() => {
    if (session?.username && mergedForUser.current !== session.username) {
      mergedForUser.current = session.username;
      mergeRemoteProfile(session.username).then((profile) => {
        setSnapshot((prev) => (prev ? { ...prev, profile } : prev));
      }).catch(() => {});
    }
  }, [session?.username]);

  const handleManualRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await loadFeed({ isManualRefresh: true });
    setRefreshing(false);
  }, [loadFeed, refreshing]);

  // Pull-to-refresh (touch + mouse drag down at page top): FEED ONLY refresh.
  useEffect(() => {
    let startY = null; let startX = null; let pulling = false;
    const THRESHOLD = 75;
    const onStart = (clientY, clientX) => {
      if (window.scrollY > 8 || refreshing) return;
      startY = clientY; startX = clientX; pulling = true;
    };
    const onMove = (clientY, clientX) => {
      if (!pulling || startY === null) return;
      const dy = clientY - startY; const dx = Math.abs(clientX - startX);
      if (dy > 0 && dy > dx * 1.6) setPullDy(Math.min(dy, 140));
      else if (dy <= 0) setPullDy(0);
    };
    const onEnd = () => {
      if (pulling && pullDyRef.current > THRESHOLD) handleManualRefresh();
      pulling = false; startY = null; setPullDy(0);
    };
    const onTouchStart = (e) => { if (e.touches[0]) onStart(e.touches[0].clientY, e.touches[0].clientX); };
    const onTouchMove = (e) => {
      if (!pulling) return;
      onMove(e.touches[0].clientY, e.touches[0].clientX);
      if (pullDyRef.current > 8 && window.scrollY <= 8) e.preventDefault();
    };
    const onPointerDown = (e) => { if (e.pointerType === 'mouse' && e.button === 0) onStart(e.clientY, e.clientX); };
    const onPointerMove = (e) => { if (e.pointerType === 'mouse') onMove(e.clientY, e.clientX); };
    const onPointerUp = (e) => { if (e.pointerType === 'mouse') onEnd(); };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [handleManualRefresh]);

  // Logo second-click (already at top) => refresh feed content.
  useEffect(() => {
    const onRefresh = () => { handleManualRefresh(); };
    window.addEventListener('deshbook:refresh-feed', onRefresh);
    return () => window.removeEventListener('deshbook:refresh-feed', onRefresh);
  }, [handleManualRefresh]);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    const meta = loadFeedMeta();
    setSnapshot({
      profile: loadProfile(),
      seenPosts: loadSeenPosts(),
      refreshSeed: meta.refreshCount + 1,
      lastTopIds: meta.lastTopIds || [],
      now: Date.now(),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const visible = useMemo(() => {
    if (!posts || !snapshot) return [];
    if (tab === 'following') {
      return rankFollowing(posts, snapshot.profile, following, snapshot.now, {
        seenPosts: snapshot.seenPosts,
        refreshSeed: snapshot.refreshSeed,
        mutedAuthors: prefs.mutedAuthors,
      }).map((post) => ({ post, reason: '' }));
    }
    const rankedAll = rankForYou(posts, snapshot.profile, following, snapshot.now, {
      seenPosts: snapshot.seenPosts,
      refreshSeed: snapshot.refreshSeed,
      lastTopIds: snapshot.lastTopIds,
      feedMode: prefs.feedMode,
      exploreRatio: prefs.exploreRatio,
      mutedAuthors: prefs.mutedAuthors,
      currentUsername: session?.username || '',
      usersByName: snapshot.usersByName || {},
    }).map((post) => {
      const cats = postCategories(post, following, snapshot.usersByName || {});
      const smartSuggested = cats.suggested && post.username?.toLowerCase() !== (session?.username || '').toLowerCase();
      return {
        post,
        suggested: smartSuggested,
        reason: smartSuggested && prefs.showReasons ? explainPost(post, snapshot.profile, following, snapshot.now, {
          seenPosts: snapshot.seenPosts,
          showReasons: true,
        }) : '',
      };
    });
    // Persistent suggested-posts snapshot (local mirror + RTDB): the
    // suggested segment keeps its recorded order across reloads and only
    // regenerates when expired, exhausted (<3 unseen left), or cleared by
    // an explicit manual refresh in loadFeed.
    const recKey = `merit-rec-posts-${session?.username || 'guest'}`;
    const nowMs = Date.now();
    let recSnap = null;
    try { recSnap = JSON.parse(localStorage.getItem(recKey) || 'null'); } catch {}
    const suggestedNow = rankedAll.filter((x) => x.suggested);
    const unseenInSnap = recSnap?.ids ? recSnap.ids.filter((id) => suggestedNow.some((x) => String(x.post.id) === String(id))).length : 0;
    const useSnap = recSnap && recSnap.expiresAt > nowMs && unseenInSnap >= 3;
    let ordered = rankedAll;
    if (useSnap) {
      const pos = new Map(recSnap.ids.map((id, i) => [String(id), i]));
      const sortedSuggested = [...suggestedNow].sort((a, b) =>
        ((pos.get(String(a.post.id)) ?? 99999) - (pos.get(String(b.post.id)) ?? 99999)) ||
        ((b.post.createdAt || 0) - (a.post.createdAt || 0)) ||
        String(a.post.id).localeCompare(String(b.post.id)));
      let sIdx = 0;
      ordered = rankedAll.map((x) => (x.suggested ? sortedSuggested[sIdx++] : x));
    } else if (suggestedNow.length) {
      const fresh = {
        generatedAt: nowMs,
        expiresAt: nowMs + 7 * 86400000,
        ids: suggestedNow.map((x) => String(x.post.id)),
      };
      try { localStorage.setItem(recKey, JSON.stringify(fresh)); } catch {}
      if (session?.id) {
        saveRecSnapshot(session.id, 'posts', {
          ...fresh,
          algorithmVersion: 'posts-v2',
          items: fresh.ids.map((id, i) => ({ postId: id, position: i, status: 'active' })),
        }).catch(() => {});
      }
    }
    return ordered;
  }, [posts, tab, following, snapshot, prefs.feedMode, prefs.exploreRatio, prefs.mutedAuthors, prefs.showReasons, session?.username]);

  // LCP: only the first post that actually carries an image gets priority
  // loading (fetchpriority=high). Previously only index 0 qualified, so a
  // text/video first post left the real LCP image lazy-loaded.
  const firstImageIndex = visible.findIndex(({ post }) =>
    (Array.isArray(post.images) && post.images.length > 0) || Boolean(post.image));

  const hidePost = useCallback((id) => {
    setPosts((ps) => (ps || []).filter((p) => p.id !== id));
  }, []);

  const handleNewPost = useCallback((post) => {
    setPosts((ps) => [post, ...(ps || []).filter((p) => String(p.id) !== String(post.id))]);
  }, []);

  const [dismissedPeople, setDismissedPeople] = useState(() => new Set());
  const peopleSuggestions = useMemo(() => {
    const byName = snapshot?.usersByName || {};
    let mirror = [];
    try { mirror = JSON.parse(localStorage.getItem(`merit-rec-friends-${session?.id || session?.username || ''}`) || '[]'); } catch {}
    const order = new Map((Array.isArray(mirror) ? mirror : []).map((n, i) => [n, i]));
    return Object.values(byName)
      .filter((u) => u?.username && u.username.toLowerCase() !== (session?.username || '').toLowerCase() && !dismissedPeople.has(u.username) && !following.includes(u.username))
      .sort((a, b) => ((order.get(a.username) ?? 9999) - (order.get(b.username) ?? 9999)) || a.username.localeCompare(b.username))
      .slice(0, 8);
  }, [snapshot, session?.username, session?.id, dismissedPeople, following]);

  // Stories come only from real followed/friend accounts, never from mock users.
  const storyUsers = useMemo(() => {
    if (!session) return [];
    const byName = snapshot?.usersByName || {};
    return Object.values(byName)
      .filter((u) => u?.username && u.username !== session.username && following.includes(u.username))
      .slice(0, 6);
  }, [snapshot, session, following]);

  return (
    <div className="app-shell">
      <link rel="canonical" href="https://merit.asf.run/" />
      <Sidebar />
      <main className="min-w-0">


        {(pullDy > 4 || refreshing) && (
          <div className="ptr-strip" role="status" aria-label="Refreshing feed" style={{ opacity: refreshing ? 1 : Math.min(1, pullDy / 60), transform: `translateY(${refreshing ? 0 : Math.min(pullDy - 4, 36)}px)` }}>
            <InfinityLoader size={300} />
          </div>
        )}

        <div className="feed-tabs" role="tablist" aria-label="Feed filter">
          <button type="button" role="tab" aria-selected={tab === 'all'} className={`feed-tab ${tab === 'all' ? 'is-active' : ''}`} onClick={() => switchTab('all')}>All posts</button>
          <button type="button" role="tab" aria-selected={tab === 'following'} className={`feed-tab ${tab === 'following' ? 'is-active' : ''}`} onClick={() => switchTab('following')}>Following</button>
        </div>

        {session && storyUsers.length > 0 && (
          <section className="fb-stories" aria-label="Stories">
            <Link href={`/profile/${session.username}`} className="fb-story-card fb-story-create">
              {session.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={session.avatar} alt="" className="fb-story-img" />
              ) : (
                <span className="fb-story-fallback"><Avatar name={session.name} size={56} ring={false} /></span>
              )}
              <span className="fb-story-create-bar">
                <span className="fb-story-plus"><Plus size={20} strokeWidth={2.6} /></span>
                <span>Create story</span>
              </span>
            </Link>
            {storyUsers.map((u) => (
              <Link key={u.username} href={`/profile/${u.username}`} className="fb-story-card" aria-label={`${u.name} story`}>
                {u.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={u.avatar} alt="" className="fb-story-img" loading="lazy" />
                ) : (
                  <span className="fb-story-fallback"><Avatar name={u.name} size={56} ring={false} /></span>
                )}
                <span className="fb-story-ring"><Avatar name={u.name} src={u.avatar} size={36} ring={false} /></span>
                <span className="fb-story-name">{u.name}</span>
              </Link>
            ))}
          </section>
        )}

        {offlineFeed && (
          <p className="offline-banner" role="status">You&apos;re offline — showing your last cached feed. Actions will sync when you reconnect.</p>
        )}
        <Composer onPosted={handleNewPost} />

        {posts === null || snapshot === null ? (
          <div aria-label="Loading posts">
            <div className="flex justify-center py-2"><InfinityLoader size={64} /></div>
            <div className="grid gap-4"><div className="skeleton" style={{ minHeight: 400 }} /><div className="skeleton" style={{ minHeight: 400 }} /><div className="skeleton" style={{ minHeight: 400 }} /></div>
          </div>
        ) : visible.length === 0 ? (
          <section className="glass-card text-center">
            <p className="font-bold text-[var(--g900)]">No posts here yet</p>
            <p className="mt-1 text-[13.5px] text-[var(--ink3)]">{tab === 'following' ? 'Posts from people you follow will appear here. Follow someone from the Friends page.' : 'Be the first to post!'}</p>
          </section>
        ) : (
          visible.map(({ post, reason }, i) => (
            <Fragment key={`${snapshot.refreshSeed}-${post.id}`}>
              <PostCard
                post={post}
                index={i}
                priorityMedia={i === firstImageIndex}
                reason={reason}
                refreshId={snapshot.refreshSeed}
                onHidePost={hidePost}
                onSharedPost={handleNewPost}
                onDeletePost={hidePost}
              />
              {session && tab === 'all' && i === 2 && peopleSuggestions.length > 0 && (
                <section className="feed-people-strip" aria-label="People you may know">
                  <div className="feed-people-head">
                    <b><UsersRound size={17} /> People you may know</b>
                  </div>
                  <div className="feed-people-row">
                    {peopleSuggestions.map((u) => {
                      const isFollowing = following.includes(u.username);
                      return (
                        <div key={u.username} className="feed-person-card">
                          <button type="button" className="feed-person-dismiss" onClick={() => { setDismissedPeople((s) => new Set(s).add(u.username)); dismissRec(session.id || session.username, 'friends', u.username).catch(() => {}); }} aria-label={`Remove ${u.name} suggestion`}><X size={16} /></button>
                          <Link href={`/profile/${u.username}`} className="feed-person-photo">
                            {u.avatar ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={u.avatar} alt={u.name} loading="lazy" />
                            ) : (
                              <span className="fb-story-fallback"><Avatar name={u.name} size={64} ring={false} /></span>
                            )}
                          </Link>
                          <div className="feed-person-body">
                            <Link href={`/profile/${u.username}`} className="feed-person-name">{u.name}</Link>
                            <small className="feed-person-sub">@{u.username}</small>
                            <button type="button" className={`pymk-add-btn ${isFollowing ? 'is-following' : ''}`} onClick={() => toggleFollowing(u.username)} aria-pressed={isFollowing}>
                              {isFollowing ? <><UserCheck size={16} /> Following</> : <><UserPlus size={16} /> Add friend</>}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <Link href="/friends" className="feed-people-seeall">See all</Link>
                </section>
              )}
            </Fragment>
          ))
        )}
      </main>
      <RightPanel />
    </div>
  );
}
