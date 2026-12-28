'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserCheck, UserPlus } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import Reveal from '@/components/Reveal';
import { getUsers } from '@/lib/db';
import { toggleFollowing, useFollowing, useSession } from '@/lib/client';

export default function FriendsPage() {
  const session = useSession();
  const following = useFollowing();
  const [users, setUsers] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    getUsers().then((remote) => {
      const byName = new Map();
      (remote || []).forEach((u) => { if (u.username) byName.set(u.username.toLowerCase(), u); });
      setUsers([...byName.values()]);
    }).catch(() => setUsers([]));
  }, [refreshTick]);

  useEffect(() => {
    const h = () => setRefreshTick((x) => x + 1);
    window.addEventListener('merit:pull-refresh', h);
    return () => window.removeEventListener('merit:pull-refresh', h);
  }, []);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="page-title">Friends</h1>
        <p className="page-sub mb-4">Find people, follow them, and see their posts in your newsfeed.</p>
        <div className="mobile-only-widgets">
          <RightPanel sections={['active', 'suggestions']} />
        </div>
        {users === null ? (
          <div className="grid gap-3"><div className="skeleton" /><div className="skeleton" /></div>
        ) : (
          <div className="grid gap-3">
            {users.filter((u) => u.username !== session?.username).map((u, i) => {
              const isFollowing = following.includes(u.username);
              return (
                <Reveal key={u.username} delay={i * 50}>
                  <div className="glass-card flex items-center gap-3 py-3.5!">
                    <Avatar name={u.name} src={u.avatar} size={48} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/profile/${u.username}`} className="block truncate font-bold text-[var(--ink)] hover:text-[var(--g700)]">{u.name}</Link>
                      <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{u.username}{u.bio ? ` · ${u.bio}` : ''}</small>
                    </div>
                    <button type="button" className={`follow-btn ${isFollowing ? 'is-following' : ''}`} onClick={() => toggleFollowing(u.username)} aria-pressed={isFollowing}>
                      {isFollowing ? <><UserCheck size={15} /> Following</> : <><UserPlus size={15} /> Follow</>}
                    </button>
                    <Link href={`/messages/${u.username}`} className="chip-btn shrink-0">Message</Link>
                  </div>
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
