'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import PostCard from '@/components/PostCard';
import Reveal from '@/components/Reveal';
import { getPosts, getUsers } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';

function SearchResults() {
  const params = useSearchParams();
  const router = useRouter();
  const [draft, setDraft] = useState(params.get('q') || '');
  const q = (params.get('q') || '').trim().toLowerCase();
  const [users, setUsers] = useState(null);
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    (async () => {
      const [remoteUsers, remotePosts] = await Promise.all([getUsers().catch(() => []), getPosts().catch(() => null)]);
      const byName = new Map();
      (remoteUsers || []).forEach((u) => { if (u.username) byName.set(u.username.toLowerCase(), u); });
      setUsers([...byName.values()]);
      setPosts(remotePosts && remotePosts.length ? remotePosts : SEED_POSTS);
    })();
  }, []);

  const matchedUsers = useMemo(() =>
    !q || !users ? [] : users.filter((u) => [u.name, u.username, u.bio].join(' ').toLowerCase().includes(q)), [q, users]);
  const matchedPosts = useMemo(() =>
    !q || !posts ? [] : posts.filter((p) => [p.text, p.authorName, p.username].join(' ').toLowerCase().includes(q)), [q, posts]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="page-title flex items-center gap-2"><Search size={24} className="text-[var(--g700)]" /> Search</h1>
        <form
          className="conv-search mb-3"
          role="search"
          onSubmit={(e) => { e.preventDefault(); router.push(draft.trim() ? `/search?q=${encodeURIComponent(draft.trim())}` : '/search'); }}
        >
          <Search size={16} className="shrink-0 text-[var(--ink3)]" />
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Search people and posts"
            aria-label="Search people and posts"
          />
        </form>
        <p className="page-sub mb-4">{q ? `"${params.get('q')}" results` : 'Find people and posts on Merit.'}</p>

        {users === null || posts === null ? (
          <div className="grid gap-3"><div className="skeleton" /><div className="skeleton" /></div>
        ) : !q ? (
          <section className="glass-card"><p className="font-semibold text-[var(--ink3)]">Trending: <Link className="tag-chip ml-1" href="/search?q=Merit">Merit.</Link> <Link className="tag-chip" href="/search?q=Wishes">Wishes</Link></p></section>
        ) : (
          <>
            {matchedUsers.length > 0 && (
              <>
                <h2 className="mb-2 text-[17px] font-extrabold text-[var(--g900)]">People ({matchedUsers.length})</h2>
                <div className="mb-5 grid gap-2">
                  {matchedUsers.map((u, i) => (
                    <Reveal key={u.username} delay={i * 40}>
                      <Link href={`/profile/${u.username}`} className="glass-card flex items-center gap-3 py-3!">
                        <Avatar name={u.name} src={u.avatar} size={44} />
                        <span className="min-w-0"><b className="block truncate">{u.name}</b><small className="block truncate text-[var(--ink3)]">@{u.username}</small></span>
                      </Link>
                    </Reveal>
                  ))}
                </div>
              </>
            )}
            <h2 className="mb-2 text-[17px] font-extrabold text-[var(--g900)]">Posts ({matchedPosts.length})</h2>
            {matchedPosts.length === 0 && matchedUsers.length === 0 ? (
              <section className="glass-card text-center"><p className="font-semibold text-[var(--ink3)]">Nothing matched. Try different words.</p></section>
            ) : matchedPosts.map((p, i) => <PostCard key={p.id} post={p} index={i} />)}
          </>
        )}
      </main>
      <RightPanel />
    </div>
  );
}

export default function SearchPage() {
  return <Suspense fallback={<main className="single-col"><div className="skeleton" /></main>}><SearchResults /></Suspense>;
}
