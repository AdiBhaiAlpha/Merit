'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity, BarChart3, Bell, Bookmark, ChevronDown, CircleUserRound, Clapperboard, Eye, EyeOff,
  Home, LogOut, MessageSquare, Moon, RefreshCw, Search, Settings, Store, Sun, UsersRound,
} from 'lucide-react';
import Avatar from './Avatar';
import BrandLogo from './BrandLogo';
import {
  getSavedAccounts, isAnonymousSession, setAnonymousMode, setSession, switchSavedAccount, useSession, useUnread,
} from '@/lib/client';
import { savePrefs, usePrefs } from '@/lib/preferences';
import { signOutFirebase } from '@/lib/auth';

const NAV = [
  { href: '/messages', label: 'Messages', icon: MessageSquare },
  { href: '/notifications', label: 'Notifications', icon: Bell },
];

export function Logo() {
  const pathname = usePathname();
  const lastClick = useRef(0);
  const onLogoClick = (e) => {
    if (pathname !== '/') return;
    e.preventDefault();
    const now = Date.now();
    if (window.scrollY > 80) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.dispatchEvent(new Event('deshbook:refresh-feed'));
    }
    lastClick.current = now;
  };
  return (
    <Link href="/" onClick={onLogoClick} className="logo-press flex items-center gap-2" aria-label="Merit home: go to top, click again to refresh the feed">
      <BrandLogo />
      <span className="cmyk-dots" aria-hidden="true"><i /><i /><i /><i /></span>
    </Link>
  );
}

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const session = useSession();
  const prefs = usePrefs();
  const unread = useUnread(session?.username);
  const [accountOpen, setAccountOpen] = useState(false);
  const [savedAccounts, setSavedAccounts] = useState([]);
  const [anonBusy, setAnonBusy] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (accountOpen) setSavedAccounts(getSavedAccounts());
  }, [accountOpen, session?.username]);

  useEffect(() => {
    if (!accountOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setAccountOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const logout = () => {
    signOutFirebase();
    setSession(null);
    setAccountOpen(false);
    router.push('/login');
  };

  const goSearch = (e) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get('q')?.trim();
    if (q) { router.push(`/search?q=${encodeURIComponent(q)}`); }
  };

  const toggleTheme = () => {
    const next = prefs.theme === 'dark' ? 'light' : 'dark';
    savePrefs({ theme: next }, session?.id);
  };

  const toggleAnon = async () => {
    if (anonBusy) return;
    setAnonBusy(true);
    await setAnonymousMode(!isAnonymousSession(session), 24);
    setAnonBusy(false);
  };

  const switchTo = (username) => {
    switchSavedAccount(username);
    setAccountOpen(false);
    router.refresh();
  };

  const otherAccounts = savedAccounts.filter((a) => a.username?.toLowerCase() !== session?.username?.toLowerCase());
  const anonOn = isAnonymousSession(session);

  return (
    <>
      <header className="site-header">
        <Logo />
        <form onSubmit={goSearch} className="header-search" role="search">
          <Search size={17} className="shrink-0 text-[var(--ink3)]" />
          <input name="q" placeholder="Search..." aria-label="Search" />
        </form>
        {/* Facebook-style center navigation above the feed */}
        <nav className="header-center-nav" aria-label="Primary shortcuts">
          {[
            { href: '/', label: 'Home', icon: Home, exact: true },
            { href: '/reels', label: 'Reels', icon: Clapperboard },
            { href: '/marketplace', label: 'Marketplace', icon: Store },
            { href: '/dashboard', label: 'Dashboard', icon: BarChart3 },
          ].map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link key={label} href={href} data-tip={label} className={`header-center-link ${active ? 'is-active' : ''}`} aria-label={label} aria-current={active ? 'page' : undefined}>
                <Icon size={24} strokeWidth={2} />
              </Link>
            );
          })}
        </nav>
        {/* Mobile: search stays collapsed to a single icon button so the
            Messages / Notifications / account icons always fit on screen. */}
        <Link href="/search" className="header-search-mobile" aria-label="Search">
          <Search size={18} strokeWidth={2.2} />
        </Link>
        <nav className="ml-auto flex items-center gap-2.5 max-[680px]:gap-[6px]" aria-label="Main navigation">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link key={href} href={href} data-tip={label} className={`icon-btn ${active ? 'is-active' : ''}`} aria-label={label} aria-current={active ? 'page' : undefined}>
                <Icon size={19} strokeWidth={2.2} />
                {href === '/notifications' && unread.notifications > 0 && <span className="badge-dot" aria-hidden="true" />}
                {href === '/messages' && unread.messages > 0 && <span className="badge-dot" aria-hidden="true" />}
              </Link>
            );
          })}

          {session ? (
            <div className="relative" ref={menuRef}>
              {/* Account Name Click -> Quick Account Menu & Switcher (distinct from Profile & Settings!) */}
              <button
                type="button"
                className={`header-account-btn ${accountOpen ? 'is-open' : ''}`}
                onClick={() => setAccountOpen((v) => !v)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                aria-label={`${session.name} — account menu`}
                title="Account menu and switcher"
              >
                <span className="header-account-avatar">
                  <Avatar name={session.name} src={session.avatar} size={36} ring={false} />
                  <span className="header-account-caret" aria-hidden="true">
                    <ChevronDown size={12} strokeWidth={3} className={accountOpen ? 'rotate-180 transition-transform' : 'transition-transform'} />
                  </span>
                </span>
              </button>

              {accountOpen && (
                <div className="account-dropdown" role="menu" aria-label="Account menu">
                  <div className="account-drop-card">
                    <Link href="/account" className="account-drop-main" onClick={() => setAccountOpen(false)}>
                      <Avatar name={session.name} src={session.avatar} size={44} />
                      <div className="min-w-0 flex-1">
                        <b className="block truncate text-[15px] text-[var(--ink)]">{session.name}</b>
                        <small className="block truncate text-[12px] text-[var(--g700)] font-bold">Open Account Centre →</small>
                      </div>
                    </Link>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[var(--line)] pt-2">
                      <Link href={`/profile/${session.username}`} className="account-mini-link" onClick={() => setAccountOpen(false)}>
                        <CircleUserRound size={15} /> Profile
                      </Link>
                      <Link href="/settings" className="account-mini-link" onClick={() => setAccountOpen(false)}>
                        <Settings size={15} /> Settings
                      </Link>
                    </div>
                  </div>

                  {/* Quick Account Switcher */}
                  {otherAccounts.length > 0 && (
                    <div className="border-t border-[var(--line)] py-1.5">
                      <p className="px-2.5 pb-1 text-[11px] font-extrabold uppercase tracking-wide text-[var(--ink3)]">Switch account</p>
                      {otherAccounts.slice(0, 3).map((acc) => (
                        <button key={acc.username} type="button" className="account-drop-item" onClick={() => switchTo(acc.username)}>
                          <Avatar name={acc.name} src={acc.avatar} size={28} ring={false} />
                          <span className="min-w-0 flex-1 text-left">
                            <b className="block truncate text-[13.5px]">{acc.name}</b>
                            <small className="block truncate text-[11.5px] text-[var(--ink3)]">@{acc.username}</small>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Quick Working Toggles */}
                  <div className="border-t border-[var(--line)] py-1.5">
                    <button type="button" className="account-drop-item" onClick={toggleAnon} disabled={anonBusy}>
                      <span className="account-drop-ico">{anonOn ? <Eye size={16} /> : <EyeOff size={16} />}</span>
                      <span className="flex-1 text-left">Anonymous mode</span>
                      <span className={`toggle-pill ${anonOn ? 'is-on' : ''}`}>{anonOn ? 'On' : 'Off'}</span>
                    </button>
                    <button type="button" className="account-drop-item" onClick={toggleTheme}>
                      <span className="account-drop-ico">{prefs.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</span>
                      <span className="flex-1 text-left">Theme</span>
                      <span className="toggle-pill">{prefs.theme === 'dark' ? 'Dark' : 'Light'}</span>
                    </button>
                  </div>

                  {/* Quick Account Center Shortcuts */}
                  <div className="border-t border-[var(--line)] py-1.5">
                    <Link href="/account?tab=saved" className="account-drop-item" onClick={() => setAccountOpen(false)}>
                      <span className="account-drop-ico"><Bookmark size={16} /></span>
                      <span>Saved posts</span>
                    </Link>
                    <Link href="/account?tab=activity" className="account-drop-item" onClick={() => setAccountOpen(false)}>
                      <span className="account-drop-ico"><Activity size={16} /></span>
                      <span>My activity</span>
                    </Link>
                    <button
                      type="button"
                      className="account-drop-item"
                      onClick={() => {
                        setAccountOpen(false);
                        if (pathname !== '/') router.push('/');
                        else window.dispatchEvent(new Event('deshbook:refresh-feed'));
                      }}
                    >
                      <span className="account-drop-ico"><RefreshCw size={16} /></span>
                      <span>Refresh feed</span>
                    </button>
                  </div>

                  <div className="border-t border-[var(--line)] pt-1.5">
                    <button type="button" className="account-drop-item text-[var(--cmyk-m)]!" onClick={logout}>
                      <span className="account-drop-ico text-[var(--cmyk-m)]!"><LogOut size={16} /></span>
                      <span>Log out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </nav>
        <span className="cmyk-bar" aria-hidden="true"><i /><i /><i /><i /></span>
      </header>
    </>
  );
}
