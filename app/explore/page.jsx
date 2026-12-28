'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import PostCard from '@/components/PostCard';
import { getPosts } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';

export default function ExplorePage() {
  const [posts, setPosts] = useState(null);
  const [onlyPhotos, setOnlyPhotos] = useState(false);

  useEffect(() => {
    getPosts().then((remote) => setPosts(remote && remote.length ? remote : SEED_POSTS)).catch(() => setPosts(SEED_POSTS));
  }, []);

  const visible = useMemo(() => {
    if (!posts) return [];
    const sorted = [...posts].sort((a, b) => Object.keys(b.reactions || {}).length - Object.keys(a.reactions || {}).length);
    return onlyPhotos ? sorted.filter((p) => p.image) : sorted;
  }, [posts, onlyPhotos]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="page-title flex items-center gap-2"><Compass size={24} className="text-[var(--cmyk-m)]" /> Explore</h1>
        <p className="page-sub mb-3">The most loved posts are here.</p>
        <div className="feed-tabs" role="tablist" aria-label="Explore filter">
          <button type="button" role="tab" aria-selected={!onlyPhotos} className={`feed-tab ${!onlyPhotos ? 'is-active' : ''}`} onClick={() => setOnlyPhotos(false)}>All posts</button>
          <button type="button" role="tab" aria-selected={onlyPhotos} className={`feed-tab ${onlyPhotos ? 'is-active' : ''}`} onClick={() => setOnlyPhotos(true)}>Posts with photos</button>
        </div>
        {posts === null ? (
          <div className="grid gap-4"><div className="skeleton" /><div className="skeleton" /></div>
        ) : visible.length === 0 ? (
          <section className="glass-card text-center"><p className="font-semibold text-[var(--ink3)]">No photo posts yet. <Link href="/" className="font-bold text-[var(--g700)]">Post the first one</Link></p></section>
        ) : (
          visible.map((p, i) => <PostCard key={p.id} post={p} index={i} />)
        )}
      </main>
      <RightPanel />
    </div>
  );
}
