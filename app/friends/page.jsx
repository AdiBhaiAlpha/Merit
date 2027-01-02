'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Compass, MoreHorizontal, Send, UserCheck, UserPlus, Users } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import Reveal from '@/components/Reveal';
import { deleteFriendRequest, getAllFriendRequests, getUsers, patchUser, pushNotification, sendFriendRequest } from '@/lib/db';
import { toggleFollowing, useFollowing, useSession } from '@/lib/client';
import { resolveRelationship } from '@/lib/relationship';

const TABS = [
  { id: 'discover', label: 'People you may know', short: 'Discover', icon: Compass },
  { id: 'friends', label: 'Your friends', short: 'Friends', icon: Users },
  { id: 'requests', label: 'Friend requests', short: 'Requests', icon: UserPlus },
  { id: 'sent', label: 'Sent requests', short: 'Sent', icon: Send },
];

export default function FriendsPage() {
  const session = useSession();
  const following = useFollowing();
  const [users, setUsers] = useState(null);
  const [allReqs, setAllReqs] = useState({});
  const [openMenu, setOpenMenu] = useState(null);
  const [tab, setTab] = useState('discover');
  const [refreshTick, setRefreshTick] = useState(0);
  const [compact, setCompact] = useState(false);

  const reload = useCallback(() => setRefreshTick((x) => x + 1), []);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 640px)');
    const read = () => setCompact(mq.matches);
    read();
    mq.addEventListener('change', read);
    return () => mq.removeEventListener('change', read);
  }, []);

  useEffect(() => {
    getUsers().then((remote) => {
      const byName = new Map();
      (remote || []).forEach((u) => { if (u.username) byName.set(u.username.toLowerCase(), u); });
      setUsers([...byName.values()]);
    }).catch(() => setUsers([]));
    getAllFriendRequests().then(setAllReqs).catch(() => setAllReqs({}));
  }, [refreshTick]);

  useEffect(() => {
    const h = () => reload();
    window.addEventListener('merit:pull-refresh', h);
    return () => window.removeEventListener('merit:pull-refresh', h);
  }, [reload]);

  const addFriend = async (u) => {
    if (!session) return;
    try {
      await sendFriendRequest(u.id || u.username, { username: session.username, name: session.name });
      pushNotification(u.id || u.username, { type: 'friend_request', fromName: session.name, fromUsername: session.username, createdAt: Date.now() });
    } catch {}
    reload();
  };
  const cancelRequest = async (u) => {
    try { await deleteFriendRequest(u.id || u.username, session.username); } catch {}
    reload();
  };
  const confirmRequest = async (u) => {
    if (!session) return;
    try {
      if (!following.includes(u.username)) toggleFollowing(u.username);
      const theirs = Array.isArray(u.following) ? u.following : [];
      if (!theirs.includes(session.username)) {
        await patchUser(u.id || u.username, { following: [...new Set([...theirs, session.username])] });
      }
      await deleteFriendRequest(session.id || session.username, u.username);
      pushNotification(u.id || u.username, { type: 'friend_request_accepted', fromName: session.name, fromUsername: session.username, createdAt: Date.now() });
    } catch {}
    reload();
  };
  const declineRequest = async (u) => {
    try { await deleteFriendRequest(session.id || session.username, u.username); } catch {}
    reload();
  };
  const unfriend = async (u) => {
    if (following.includes(u.username)) toggleFollowing(u.username);
    const theirs = Array.isArray(u.following) ? u.following : [];
    try { await patchUser(u.id || u.username, { following: theirs.filter((x) => x !== session.username) }); } catch {}
    reload();
  };

  const others = useMemo(
    () => (users || []).filter((u) => u.username !== session?.username),
    [users, session?.username],
  );
  const relOf = useCallback(
    (u) => resolveRelationship({ session, target: u, myFollowing: following, allFriendRequests: allReqs }),
    [session, following, allReqs],
  );
  const counts = useMemo(() => ({
    friends: others.filter((u) => relOf(u).isFriend).length,
    requests: others.filter((u) => relOf(u).receivedRequest).length,
    sent: others.filter((u) => relOf(u).sentRequest).length,
  }), [others, relOf]);

  const visible = others.filter((u) => {
    const rel = relOf(u);
    if (tab === 'friends') return rel.isFriend;
    if (tab === 'requests') return Boolean(rel.receivedRequest);
    if (tab === 'sent') return rel.sentRequest;
    return !rel.isFriend; // People you may know
  });

  const activeTab = TABS.find((t) => t.id === tab);

  const mutualOf = (u) => following.filter((x) => (Array.isArray(u.following) ? u.following : []).includes(x)).length;

  // ONE primary action per relationship state (label shown or icon-only).
  const renderPrimary = (u, rel, iconOnlyLabel) => {
    const L = (text) => (iconOnlyLabel ? <span className="friend-btn-label">{text}</span> : text);
    if (rel.primary === 'confirm') return (
      <button type="button" className="primary-btn friend-primary shrink-0" onClick={() => confirmRequest(u)} aria-label={`Confirm friend request from ${u.name}`}>
        <UserCheck size={15} /> {L('Confirm')}
      </button>
    );
    if (rel.primary === 'cancelRequest') return (
      <button type="button" className="profile-action-btn friend-primary shrink-0" onClick={() => cancelRequest(u)} aria-label="Cancel friend request">
        <UserCheck size={15} /> {L('Request Sent')}
      </button>
    );
    if (rel.primary === 'friends') return (
      <button type="button" className="profile-action-btn friend-primary shrink-0" aria-label={`${u.name} is your friend`}>
        <UserCheck size={15} /> {L('Friends')}
      </button>
    );
    if (rel.primary === 'addFriend') return (
      <button type="button" className="primary-btn friend-primary shrink-0" onClick={() => addFriend(u)} aria-label={`Add ${u.name} as a friend`}>
        <UserPlus size={15} /> {L('Add Friend')}
      </button>
    );
    if (rel.primary === 'followToggle') return (
      <button type="button" className={`follow-btn friend-primary shrink-0 ${rel.isFollowing ? 'is-following' : ''}`} onClick={() => toggleFollowing(u.username)} aria-pressed={rel.isFollowing} aria-label={rel.isFollowing ? `Unfollow ${u.name}` : `Follow ${u.name}`}>
        {rel.isFollowing ? <><UserCheck size={15} /> {L('Following')}</> : <><UserPlus size={15} /> {L('Follow')}</>}
      </button>
    );
    return null;
  };

  // "See options" overflow with the remaining relevant actions.
  const renderOptions = (u, rel) => {
    const menuOpen = openMenu === u.username;
    return (
      <div className="profile-menu-wrap shrink-0" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpenMenu(null); }}>
        <button
          type="button"
          className="chip-btn !px-3"
          onClick={() => setOpenMenu(menuOpen ? null : u.username)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label={`More options for ${u.name}`}
        >
          <MoreHorizontal size={18} />
        </button>
        {menuOpen && (
          <div className="profile-more-menu profile-action-menu" role="menu" aria-label={`Options for ${u.name}`}>
            {rel.canFollowToggle && (
              <button type="button" role="menuitem" className="profile-more-item" onClick={() => { toggleFollowing(u.username); setOpenMenu(null); }}>
                {rel.isFollowing ? 'Unfollow' : 'Follow'}
              </button>
            )}
            {rel.receivedRequest && (
              <button type="button" role="menuitem" className="profile-more-item" onClick={() => { declineRequest(u); setOpenMenu(null); }}>Decline request</button>
            )}
            {rel.sentRequest && (
              <button type="button" role="menuitem" className="profile-more-item" onClick={() => { cancelRequest(u); setOpenMenu(null); }}>Cancel request</button>
            )}
            {rel.isFriend && (
              <button type="button" role="menuitem" className="profile-more-item" onClick={() => { unfriend(u); setOpenMenu(null); }}>Unfriend</button>
            )}
            {rel.canMessage && (
              <Link href={`/messages/${u.username}`} role="menuitem" className="profile-more-item min-[641px]:hidden" onClick={() => setOpenMenu(null)}>Message</Link>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderRow = (u, i) => {
    const rel = relOf(u);
    return (
      <Reveal delay={i * 50}>
        <div className="glass-card friend-row flex items-center gap-3 py-3.5!">
          <Avatar name={u.name} src={u.avatar} size={compact ? 56 : 48} />
          <div className="min-w-0 flex-1">
            {/* Line 1: Name - @username (handle joins the name line on mobile) */}
            <Link href={`/profile/${u.username}`} className="block truncate font-bold text-[var(--ink)] hover:text-[var(--g700)]">
              {u.name}<span className="friend-handle font-semibold text-[var(--ink3)]"> - @{u.username}</span>
            </Link>
            {/* Line 2: desktop "@username · bio", mobile bio only */}
            <small className="friend-sub-desktop block truncate text-[12.5px] text-[var(--ink3)]">@{u.username}{u.bio ? ` · ${u.bio}` : ''}</small>
            {u.bio && <small className="friend-sub-mobile block truncate text-[12.5px] text-[var(--ink3)]">{u.bio}</small>}
          </div>
          {renderPrimary(u, rel, true)}
          {rel.canMessage && (
            <Link href={`/messages/${u.username}`} className="chip-btn shrink-0 max-[640px]:hidden">Message</Link>
          )}
          {renderOptions(u, rel)}
        </div>
      </Reveal>
    );
  };

  // Facebook-style friend card (desktop): big photo on top, name, mutual
  // friends, then actions. Used for every friend/follow list on wide screens.
  const renderCard = (u) => {
    const rel = relOf(u);
    const mutual = mutualOf(u);
    return (
      <div className="glass-card friend-card flex h-full flex-col overflow-hidden p-0!">
        <Link href={`/profile/${u.username}`} className="block" aria-label={u.name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={u.avatar || '/assets/avatars/default-pfp.svg'}
            alt=""
            className="friend-card-img"
            onError={(e) => { e.currentTarget.src = '/assets/avatars/default-pfp.svg'; }}
          />
        </Link>
        <div className="flex flex-1 flex-col gap-0.5 p-3">
          <Link href={`/profile/${u.username}`} className="block truncate font-bold text-[var(--ink)] hover:text-[var(--g700)]">{u.name}</Link>
          <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{u.username}</small>
          {mutual > 0 && (
            <small className="block truncate text-[12.5px] text-[var(--ink3)]">
              {mutual} mutual friend{mutual > 1 ? 's' : ''}
            </small>
          )}
          <div className="mt-auto flex items-center gap-2 pt-2.5">
            {renderPrimary(u, rel, false)}
            {rel.canMessage && (
              <Link href={`/messages/${u.username}`} className="chip-btn shrink-0">Message</Link>
            )}
            {renderOptions(u, rel)}
          </div>
        </div>
      </div>
    );
  };

  const renderItem = (u, i) => (
    <div key={u.username} className="friend-item">
      <div className="friend-rowwrap">{renderRow(u, i)}</div>
      <div className="friend-cardwrap">{renderCard(u)}</div>
    </div>
  );

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="sr-only">Friends</h1>

        {/* Icon tabs: Discover / Your Friends / Friend Requests / Sent Requests */}
        <div className="friend-tabs mb-3" role="tablist" aria-label="Friends sections">
          {TABS.map(({ id, short, icon: Icon }) => {
            const badge = id === 'friends' ? counts.friends : id === 'requests' ? counts.requests : id === 'sent' ? counts.sent : 0;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`friend-tab ${tab === id ? 'is-active' : ''}`}
                onClick={() => setTab(id)}
              >
                <span className="friend-tab-ico">
                  <Icon size={19} />
                  {badge > 0 && <span className="friend-tab-badge">{badge}</span>}
                </span>
                <span className="friend-tab-label">{short}</span>
              </button>
            );
          })}
        </div>

        <h2 className="page-title mb-3">{activeTab.label}</h2>

        {users === null ? (
          <div className="grid gap-3"><div className="skeleton" /><div className="skeleton" /></div>
        ) : visible.length === 0 ? (
          <section className="glass-card text-center">
            <p className="font-bold text-[var(--ink)]">
              {tab === 'friends' ? 'No friends yet.' : tab === 'requests' ? 'No friend requests.' : tab === 'sent' ? 'No sent requests.' : 'No new people to show.'}
            </p>
            <p className="mt-1 text-[13px] text-[var(--ink3)]">
              {tab === 'discover' ? 'Everyone on Merit is already your friend.' : 'When something changes here, it will appear in this list.'}
            </p>
          </section>
        ) : (
          <div className="friend-listgrid grid gap-3">
            {visible.map(renderItem)}
          </div>
        )}
      </main>
      <RightPanel />
    </div>
  );
}
