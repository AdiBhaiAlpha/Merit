'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronDown, ChevronUp, CircleUserRound, EyeOff, Home, Settings, ShieldCheck, Users,
} from 'lucide-react';
import Avatar from './Avatar';
import { isAnonymousSession, useFollowing, usePinnedUsers, useSession } from '@/lib/client';
import { getUsers } from '@/lib/db';
import { isLeftRailVisible } from '@/lib/navigationPolicy';

const FOOTER_LINKS = [
  { href: '/legal/privacy', label: 'Privacy' },
  { href: '/legal/terms', label: 'Terms' },
  { href: '/legal/advertising', label: 'Advertising' },
  { href: '/legal/ad-choices', label: 'Ad Choices' },
  { href: '/legal/cookies', label: 'Cookies' },
  { href: '/legal/more', label: 'Legal & help', ariaLabel: 'More Merit legal, help and policy pages' },
];

const ITEMS = [
  { href: '/', label: 'News Feed', icon: Home },
  { href: '/friends', label: 'Friends', icon: Users },
  { href: '__profile__', label: 'Profile', icon: CircleUserRound },
  { href: '/account', label: 'Account Centre', icon: ShieldCheck },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const session = useSession();
  const following = useFollowing();
  const pinnedUsers = usePinnedUsers();
  const [navExpanded, setNavExpanded] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const profileHref = session?.username ? `/profile/${session.username}` : '/profile';

  const railVisible = isLeftRailVisible(pathname);

  useEffect(() => {
    if (!railVisible) return;
    getUsers().then((remote) => {
      const byName = new Map();
      (remote || []).forEach((u) => { if (u?.username) byName.set(u.username.toLowerCase(), u); });
      setAllUsers([...byName.values()]);
    }).catch(() => {});
  }, []);

  const shortcuts = allUsers.filter((u) => pinnedUsers.includes(u.username)).slice(0, 5);
  const visibleItems = navExpanded ? ITEMS : ITEMS.slice(0, 3);

  // Context-aware rail: hidden on focused/immersive/auth/legal routes.
  // The surrounding .app-shell collapses its rail column via CSS :has().
  if (!railVisible) return null;

  return (
    <aside className="side-nav" aria-label="Side navigation">
      {session ? (
        /* Account Name click -> Account Center (/account), NOT duplicate Profile! */
        <Link href="/account" className="side-user" title="Account Centre and insights">
          <Avatar name={session.name} src={session.avatar} size={36} ring={false} />
          <span className="min-w-0">
            <b className="block truncate text-[15px] font-medium text-[#050505]">{session.name}</b>
            {isAnonymousSession(session) && <small className="anon-badge"><EyeOff size={12} /> Anonymous mode on</small>}
          </span>
        </Link>
      ) : null}
      <nav className="flex flex-col">
        {visibleItems.map(({ href, label, icon: Icon }) => {
          const target = href === '__profile__' ? profileHref : href;
          const active =
            href === '__profile__'
              ? (pathname === '/profile' || (session && pathname === `/profile/${session.username}`))
              : href === '/'
              ? pathname === '/'
              : pathname.startsWith(target);
          return (
            <Link key={label} href={target} className={`side-link ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined}>
              <span className="side-ico"><Icon size={24} strokeWidth={2} /></span>
              {label}
            </Link>
          );
        })}
        <button type="button" className="side-link side-more-btn" onClick={() => setNavExpanded((v) => !v)} aria-expanded={navExpanded}>
          <span className="side-ico side-more-ico">{navExpanded ? <ChevronUp size={20} strokeWidth={2.4} /> : <ChevronDown size={20} strokeWidth={2.4} />}</span>
          {navExpanded ? 'See less' : 'See more'}
        </button>
      </nav>
      {session && shortcuts.length > 0 && (
        <>
          <hr className="side-divider" />
          <h3 className="side-shortcuts-title">Your shortcuts</h3>
          <div className="flex flex-col">
            {shortcuts.map((u) => (
              <Link key={u.username} href={`/profile/${u.username}`} className="side-link shortcut-row">
                <span className="shortcut-thumb">
                  {u.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={u.avatar} alt="" />
                  ) : (
                    <Avatar name={u.name} size={36} ring={false} />
                  )}
                </span>
                <span className="min-w-0 truncate">{u.name}</span>
              </Link>
            ))}
          </div>
        </>
      )}
      <div className="side-footer-note">Merit. · 2026</div>
      <div className="side-footer-links">
        {FOOTER_LINKS.map(({ href, label, ariaLabel }, i) => (
          <span key={href} className="inline-flex items-center">
            {i > 0 && <span aria-hidden="true">·</span>}
            <Link href={href} aria-label={ariaLabel}>{label}</Link>
          </span>
        ))}
      </div>
    </aside>
  );
}
