'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, ChevronDown, ChevronUp, Clapperboard, Heart, Volume2, VolumeX } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import Avatar from '@/components/Avatar';
import { getReels } from '@/lib/db';
import { deleteReel, requestPlaybackUrl } from '@/lib/reelsClient';
import { auth } from '@/lib/auth';
import { toggleFollowing, useFollowing, useSession } from '@/lib/client';
import { toggleSavedPost, useSavedPosts } from '@/lib/preferences';
import { InfinityLoader } from '@/components/loaders';
import { putCachedReel } from '@/lib/offline/db';

const LIKES_KEY = 'merit-reel-likes';

export default function ReelsPage() {
  const router = useRouter();
  const session = useSession();
  const following = useFollowing();
  const savedIds = useSavedPosts();
  const [reels, setReels] = useState(null);
  const [muted, setMuted] = useState(true);
  const [urls, setUrls] = useState({});
  const [failed, setFailed] = useState({});
  const [liked, setLiked] = useState({});
  const [myUid, setMyUid] = useState('');
  const scrollerRef = useRef(null);
  const requestedRef = useRef(new Set());

  useEffect(() => {
    getReels().then(setReels).catch(() => setReels([]));
    try { setLiked(JSON.parse(localStorage.getItem(LIKES_KEY) || '{}')); } catch {}
    const unsub = auth?.onAuthStateChanged?.((u) => setMyUid(u?.uid || ''));
    return () => { try { unsub?.(); } catch {} };
  }, []);

  const fetchPlayback = useCallback(async (reel) => {
    if (!reel?.videoId || requestedRef.current.has(reel.videoId)) return;
    requestedRef.current.add(reel.videoId);
    putCachedReel(reel).catch(() => {});
    try {
      // Offline first: locally cached copy (watched reels only, LRU-capped).
      try {
        const cache = await caches.open('merit-reels-v1');
        const hit = await cache.match(`/reel-media/${reel.videoId}`);
        if (hit) {
          const blob = await hit.blob();
          setUrls((s) => ({ ...s, [reel.videoId]: URL.createObjectURL(blob) }));
          return;
        }
      } catch {}
      const data = await requestPlaybackUrl(reel.videoId);
      setUrls((s) => ({ ...s, [reel.videoId]: data.playbackUrl }));
      // Opportunistically cache the watched reel for offline playback.
      try {
        const cache = await caches.open('merit-reels-v1');
        const res = await fetch(data.playbackUrl);
        if (res.ok) {
          const blob = await res.blob();
          if (blob.size <= 100 * 1024 * 1024) {
            await cache.put(`/reel-media/${reel.videoId}`, new Response(blob, { headers: { 'Content-Type': 'video/mp4' } }));
            const keys = await cache.keys();
            if (keys.length > 10) await cache.delete(keys[0].url);
          }
        }
      } catch {}
    } catch {
      setFailed((s) => ({ ...s, [reel.videoId]: true }));
    }
  }, []);

  // Only the visible reel plays; fetch its signed URL on demand and prefetch next.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !reels?.length) return undefined;
    const items = [...root.querySelectorAll('[data-reel]')];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const vid = entry.target.querySelector('video');
        const idx = Number(entry.target.dataset.index || 0);
        if (entry.isIntersecting) {
          fetchPlayback(reels[idx]);
          if (reels[idx + 1]) fetchPlayback(reels[idx + 1]);
          if (vid) { vid.muted = muted; vid.play().catch(() => {}); }
        } else if (vid) {
          vid.pause();
        }
      });
    }, { root, threshold: 0.6 });
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [reels, muted, fetchPlayback]);

  const openCreateReel = () => router.push('/reels/create');
  const scrollByOne = (dir) => scrollerRef.current?.scrollBy({ top: dir * scrollerRef.current.clientHeight, behavior: 'smooth' });

  const toggleLike = (reel) => {
    setLiked((prev) => {
      const next = { ...prev, [reel.videoId]: !prev[reel.videoId] };
      try { localStorage.setItem(LIKES_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const removeReel = async (reel) => {
    if (!window.confirm('Delete this reel permanently?')) return;
    try {
      await deleteReel(reel.videoId);
      setReels((rs) => (rs || []).filter((r) => r.videoId !== reel.videoId));
    } catch {}
  };

  if (reels === null) {
    return (
      <div className="reels-shell"><Sidebar />
        <main className="reels-main flex items-center justify-center"><InfinityLoader size={80} /></main>
      </div>
    );
  }

  return (
    <div className="reels-shell">
      <Sidebar />
      <main className="reels-main">
        <div className="reels-scroller" ref={scrollerRef} aria-label="Reels">
          {reels.length === 0 && (
            <section className="reels-empty">
              <Clapperboard size={44} className="text-[var(--ink3)]" />
              <h1 className="mt-3 text-[20px] font-bold text-white">No reels yet</h1>
              <p className="mt-1 max-w-sm text-center text-[14px] text-white/70">
                Be the first to publish a reel. Videos are stored privately and played through secure signed links.
              </p>
              <button type="button" className="primary-btn mt-4" onClick={openCreateReel}>Create reel</button>
            </section>
          )}
          {reels.map((reel, idx) => {
            const isLiked = Boolean(liked[reel.videoId]);
            const isFollowing = reel.ownerUsername ? following.includes(reel.ownerUsername) : false;
            const isMine = Boolean(myUid && reel.ownerId === myUid);
            return (
              <section key={reel.videoId} data-reel={reel.videoId} data-index={idx} className="reel-item">
                <div className="reel-stage">
                  {failed[reel.videoId] ? (
                    <div className="reel-error">
                      <p>Couldn&apos;t load this video.</p>
                      <button
                        type="button"
                        className="chip-btn"
                        onClick={() => { requestedRef.current.delete(reel.videoId); setFailed((s) => ({ ...s, [reel.videoId]: false })); fetchPlayback(reel); }}
                      >
                        Retry
                      </button>
                    </div>
                  ) : (
                    <video
                      src={urls[reel.videoId] || undefined}
                      poster={reel.thumbnailUrl || undefined}
                      loop
                      playsInline
                      muted={muted}
                      preload="none"
                      onClick={(e) => { const v = e.currentTarget; if (v.paused) v.play().catch(() => {}); else v.pause(); }}
                    />
                  )}
                  <div className="reel-gradient" aria-hidden="true" />
                  <div className="reel-creator">
                    {reel.ownerUsername ? (
                      <span className="flex items-center gap-2">
                        <Link href={`/profile/${reel.ownerUsername}`} className="reel-creator-row">
                          <Avatar name={reel.ownerName || reel.ownerUsername} src={reel.ownerAvatar} size={36} ring={false} />
                          <b>@{reel.ownerUsername}</b>
                        </Link>
                        {session && reel.ownerUsername !== session.username && (
                          <button type="button" className={`follow-btn !px-3 !py-1.5 text-[12.5px] ${isFollowing ? 'is-following' : ''}`} onClick={() => toggleFollowing(reel.ownerUsername)} aria-pressed={isFollowing}>
                            {isFollowing ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </span>
                    ) : (
                      <span className="reel-creator-row"><Avatar name={reel.ownerName || 'Creator'} src={reel.ownerAvatar} size={36} ring={false} /><b>{reel.ownerName || 'Creator'}</b></span>
                    )}
                    {reel.caption && <p className="reel-caption">{reel.caption}</p>}
                    {isMine && (
                      <button type="button" className="chip-btn !py-1" onClick={() => removeReel(reel)}>Delete reel</button>
                    )}
                  </div>
                  <div className="reel-rail">
                    <button type="button" aria-label={isLiked ? 'Unlike' : 'Like'} aria-pressed={isLiked} onClick={() => toggleLike(reel)}>
                      <Heart size={24} fill={isLiked ? '#f02849' : 'none'} color={isLiked ? '#f02849' : '#fff'} />
                    </button>
                    <button type="button" aria-label={savedIds.includes(reel.videoId) ? 'Unsave' : 'Save'} aria-pressed={savedIds.includes(reel.videoId)} onClick={() => toggleSavedPost(reel.videoId)}>
                      <Bookmark size={24} fill={savedIds.includes(reel.videoId) ? '#fff' : 'none'} />
                    </button>
                    <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} aria-pressed={!muted} onClick={() => setMuted((m) => !m)}>
                      {muted ? <VolumeX size={24} /> : <Volume2 size={24} />}
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        {reels.length > 1 && (
          <div className="reel-nav-btns">
            <button type="button" onClick={() => scrollByOne(-1)} aria-label="Previous reel"><ChevronUp size={22} /></button>
            <button type="button" onClick={() => scrollByOne(1)} aria-label="Next reel"><ChevronDown size={22} /></button>
          </div>
        )}
        <button type="button" className="primary-btn reel-create-fab" onClick={openCreateReel} aria-label="Create a reel">Create reel</button>
      </main>
    </div>
  );
}
