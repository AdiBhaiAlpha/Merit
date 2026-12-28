'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import PostCard from '@/components/PostCard';
import { getPostById, getPosts } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';

export default function PostPage() {
  const params = useParams();
  const pathname = usePathname();
  const id = (params?.id && params.id !== '_')
    ? String(params.id)
    : decodeURIComponent((pathname || '').split('/').filter(Boolean)[1] || '');
  const [post, setPost] = useState(undefined);

  useEffect(() => {
    (async () => {
      const direct = await getPostById(id).catch(() => null);
      if (direct) { setPost(direct); return; }
      const remote = await getPosts().catch(() => null);
      const all = [...(remote && remote.length ? remote : []), ...SEED_POSTS];
      setPost(all.find((p) => String(p.id) === String(id)) || null);
    })();
  }, [id]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <Link href="/" className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--g700)]"><ArrowLeft size={16} /> Back to newsfeed</Link>
        {post === undefined ? (
          <div className="skeleton" style={{ minHeight: 220 }} />
        ) : post === null ? (
          <section className="glass-card text-center">
            <h1 className="text-[20px] font-extrabold text-[var(--g900)]">Post not found</h1>
            <p className="mt-1 text-[13.5px] text-[var(--ink3)]">This post may have been deleted or the link is wrong.</p>
            <Link href="/" className="primary-btn mt-4">Go to newsfeed</Link>
          </section>
        ) : (
          <PostCard post={post} index={0} defaultShowComments />
        )}
      </main>
      <RightPanel />
    </div>
  );
}
