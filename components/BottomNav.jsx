'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Plus, UsersRound } from 'lucide-react';
import Avatar from './Avatar';
import { useSession, useUnread } from '@/lib/client';
import { formatCount, usePrefs } from '@/lib/preferences';
import { getRailVisibility } from '@/lib/navigationPolicy';

// Mobile-only bottom navigation (Facebook-style): this is THE mobile nav.
// the header hamburger/drawer was removed so nothing is duplicated.
// Center "+" opens the composer; Home tap at top refreshes the feed.
export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const prefs = usePrefs();
  const unread = useUnread(session?.username);
  const fmt = (n) => formatCount(n, 'en');

  // Focused/immersive routes (create flows, auth, legal, active chat) hide
  // the mobile bottom nav too — visibility follows the same central policy.
  if (!getRailVisibility(pathname).showLeftRail) return null;

  const openComposer = () => router.push('/post/create');

  const isActive = (href) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      <Link href="/" className={`bn-item ${isActive('/') ? 'is-active' : ''}`} aria-current={isActive('/') ? 'page' : undefined}>
        <svg width="23" height="23" viewBox="0 0 24 24" fill={isActive('/') ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" fill={isActive('/') ? 'var(--g100)' : 'none'} /></svg>
        Home
      </Link>

      <Link href="/friends" className={`bn-item ${isActive('/friends') ? 'is-active' : ''}`} aria-current={isActive('/friends') ? 'page' : undefined}>
        <UsersRound size={23} strokeWidth={2.1} aria-hidden="true" />
        Friends
      </Link>

      <span className="bn-create-wrap">
        <button type="button" className="bn-create" onClick={openComposer} aria-label="Write a new post">
          <Plus size={24} strokeWidth={2.6} />
        </button>
        Create
      </span>

      <Link href="/notifications" className={`bn-item ${isActive('/notifications') ? 'is-active' : ''}`} aria-current={isActive('/notifications') ? 'page' : undefined}>
        <Bell size={23} strokeWidth={2.1} aria-hidden="true" />
        Notify
        {unread.notifications > 0 && <span className="bn-badge" aria-label={`${fmt(unread.notifications)} unread notifications`}>{fmt(unread.notifications)}</span>}
      </Link>

      <Link href="/profile" className={`bn-item ${isActive('/profile') ? 'is-active' : ''}`} aria-current={isActive('/profile') ? 'page' : undefined}>
        {session ? (
          <Avatar name={session.name} src={session.avatar} size={24} ring={false} />
        ) : (
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
        )}
        Profile
        {unread.messages > 0 && <span className="bn-badge" aria-label={`${fmt(unread.messages)} unread messages`}>{fmt(unread.messages)}</span>}
      </Link>
    </nav>
  );
}
