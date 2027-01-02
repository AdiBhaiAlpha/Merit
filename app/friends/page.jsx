'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal, UserCheck, UserPlus } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import Reveal from '@/components/Reveal';
import { deleteFriendRequest, getAllFriendRequests, getUsers, patchUser, pushNotification, sendFriendRequest } from '@/lib/db';
import { toggleFollowing, useFollowing, useSession } from '@/lib/client';
import { resolveRelationship } from '@/lib/relationship';

export default function FriendsPage() {
  const session = useSession();
  const following = useFollowing();
  const [users, setUsers] = useState(null);
  const [allReqs, setAllReqs] = useState({});
  const [openMenu, setOpenMenu] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const reload = useCallback(() => setRefreshTick((x) => x + 1), []);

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

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="page-title">Friends</h1>
        <p className="page-sub mb-4">People on Merit — friend requests, follows and messages follow each profile&apos;s privacy settings.</p>
        {users === null ? (
          <div className="grid gap-3"><div className="skeleton" /><div className="skeleton" /></div>
        ) : (
          <div className="grid gap-3">
            {users.filter((u) => u.username !== session?.username).map((u, i) => {
              const rel = resolveRelationship({ session, target: u, myFollowing: following, allFriendRequests: allReqs });
              const menuOpen = openMenu === u.username;
              return (
                <Reveal key={u.username} delay={i * 50}>
                  <div className="glass-card flex items-center gap-3 py-3.5!">
                    <Avatar name={u.name} src={u.avatar} size={48} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/profile/${u.username}`} className="block truncate font-bold text-[var(--ink)] hover:text-[var(--g700)]">{u.name}</Link>
                      <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{u.username}{u.bio ? ` · ${u.bio}` : ''}</small>
                    </div>
                    {/* Exactly ONE primary action per relationship state. */}
                    {rel.primary === 'confirm' && (
                      <button type="button" className="primary-btn shrink-0" onClick={() => confirmRequest(u)}>
                        <UserCheck size={15} /> Confirm
                      </button>
                    )}
                    {rel.primary === 'cancelRequest' && (
                      <button type="button" className="profile-action-btn shrink-0" onClick={() => cancelRequest(u)} aria-label="Cancel friend request">
                        <UserCheck size={15} /> Request Sent
                      </button>
                    )}
                    {rel.primary === 'friends' && (
                      <button type="button" className="profile-action-btn shrink-0" aria-label={`${u.name} is your friend`}>
                        <UserCheck size={15} /> Friends
                      </button>
                    )}
                    {rel.primary === 'addFriend' && (
                      <button type="button" className="primary-btn shrink-0" onClick={() => addFriend(u)}>
                        <UserPlus size={15} /> Add Friend
                      </button>
                    )}
                    {rel.primary === 'followToggle' && (
                      <button type="button" className={`follow-btn shrink-0 ${rel.isFollowing ? 'is-following' : ''}`} onClick={() => toggleFollowing(u.username)} aria-pressed={rel.isFollowing}>
                        {rel.isFollowing ? <><UserCheck size={15} /> Following</> : <><UserPlus size={15} /> Follow</>}
                      </button>
                    )}
                    {rel.canMessage && (
                      <Link href={`/messages/${u.username}`} className="chip-btn shrink-0 max-[640px]:hidden">Message</Link>
                    )}
                    {/* See options: the remaining relevant actions live here. */}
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
