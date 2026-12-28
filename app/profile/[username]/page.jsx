'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  Briefcase, CalendarDays, Camera, Check, ChevronDown, EyeOff, GraduationCap, Grid3X3,
  Image as ImageIcon, Link2, Loader2, MapPin, MessageSquare, MoreHorizontal, Pencil, UserCheck, UserPlus, Users, X,
} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import Avatar from '@/components/Avatar';
import PostCard from '@/components/PostCard';
import Composer from '@/components/Composer';
import { deleteFriendRequest, getFriendRequests, getPosts, getUsers, patchUser, pushNotification, sendFriendRequest } from '@/lib/db';
import { SEED_POSTS } from '@/lib/seed';
import {
  isAnonymousSession, isOnline, setAnonymousMode, setSession, timeAgo,
  toggleFollowing, togglePinnedUser, uploadImage, useFollowing, usePinnedUsers, usePresence, useSession,
} from '@/lib/client';
import { formatCount, toggleMuteAuthor, getPinnedPostId, setPinnedPostId, usePrefs } from '@/lib/preferences';

export default function ProfilePage() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const username = (params?.username && params.username !== '_')
    ? String(params.username)
    : decodeURIComponent((pathname || '').split('/').filter(Boolean)[1] || '');
  const session = useSession();
  const prefs = usePrefs();
  const following = useFollowing();
  const pinnedUsers = usePinnedUsers();
  const presence = usePresence(username);
  const fmt = (n) => formatCount(n, prefs.numberFormat);

  const [user, setUser] = useState(null);
  const [allUsers, setAllUsers] = useState([]);
  const [posts, setPosts] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState('posts'); // 'posts' | 'about' | 'photos' | 'following'
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sentRequest, setSentRequest] = useState(false);
  const [receivedRequest, setReceivedRequest] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  useEffect(() => {
    const h = () => setRefreshTick((x) => x + 1);
    window.addEventListener('merit:pull-refresh', h);
    return () => window.removeEventListener('merit:pull-refresh', h);
  }, []);
  const goFriends = (anchor) => {
    setTab('friends');
    setTimeout(() => document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  };
  const onTabKeyDown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const tabs = [...e.currentTarget.querySelectorAll('[role="tab"]')];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[n]?.focus();
    tabs[n]?.click();
  };
  useEffect(() => {
    document.querySelector('.profile-tab.is-active')?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [tab]);
  const [pinnedId, setPinnedId] = useState('');
  const [anonBusy, setAnonBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [lightbox, setLightbox] = useState('');

  // Inline Edit Profile Modal state (right on Profile, NOT redirecting to /settings!)
  const [editOpen, setEditOpen] = useState(false);
  const editInitialRef = useRef('');
  const dirtyRef = useRef(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const closeEditor = () => {
    if (dirtyRef.current && !window.confirm('You have unsaved changes. Close without saving?')) return;
    setEditOpen(false);
  };
  const scrollToEpSection = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const [editForm, setEditForm] = useState({ name: '', bio: '', work: '', education: '', city: '', website: '', friendRequestPermission: 'everyone', messagePermission: 'everyone' });
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [editBusy, setEditBusy] = useState('');
  const [editMsg, setEditMsg] = useState('');
  const [editErr, setEditErr] = useState('');

  // Evaluate dirty state only after the form state hooks have initialized.
  const isDirty = editOpen && editInitialRef.current !== JSON.stringify({ ...editForm, avatar: editAvatar, cover: editCover });
  dirtyRef.current = isDirty;

  useEffect(() => {
    setPinnedId(getPinnedPostId(username));
    (async () => {
      const [users, allPosts] = await Promise.all([getUsers(), getPosts()]);
      const byName = new Map();
      (users || []).forEach((u) => { if (u.username) byName.set(u.username.toLowerCase(), u); });
      const mergedUsers = [...byName.values()];
      setAllUsers(mergedUsers);
      const found = byName.get(String(username).toLowerCase());
      const mergedPosts = allPosts && allPosts.length ? allPosts : SEED_POSTS;
      if (!found) {
        const byPosts = mergedPosts.filter((p) => p.username?.toLowerCase() === String(username).toLowerCase());
        if (byPosts.length) {
          setUser({ name: byPosts[0].authorName, username: byPosts[0].username, avatar: byPosts[0].avatar, bio: '' });
          setPosts(byPosts);
        } else setNotFound(true);
        return;
      }
      setUser(found);
      setPosts(mergedPosts.filter((p) => !p.isAnonymous && p.username?.toLowerCase() === found.username.toLowerCase()));
    })();
  }, [username, refreshTick]);

  const mine = Boolean(session && user && session.username?.toLowerCase() === user.username?.toLowerCase());
  const isFollowing = user ? following.includes(user.username) : false;

  const sortedPosts = useMemo(() => {
    if (!posts) return [];
    const list = [...posts].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!pinnedId) return list;
    const pinIdx = list.findIndex((p) => String(p.id) === String(pinnedId));
    if (pinIdx > 0) {
      const [pinned] = list.splice(pinIdx, 1);
      list.unshift(pinned);
    }
    return list;
  }, [posts, pinnedId]);

  const photos = useMemo(
    () => (posts || []).filter((p) => p.image).map((p) => ({ id: p.id, url: p.image, text: p.text })),
    [posts],
  );

  const totalReactions = useMemo(
    () => (posts || []).reduce((sum, p) => sum + Object.values(p.reactions || {}).filter(Boolean).length, 0),
    [posts],
  );

  const profileFollowingNames = mine ? following : (Array.isArray(user?.following) ? user.following : []);
  const followingUsers = useMemo(
    () => allUsers.filter((u) => profileFollowingNames.includes(u.username)),
    [allUsers, profileFollowingNames],
  );
  const followerUsers = useMemo(
    () => (user ? allUsers.filter((u) => Array.isArray(u.following) && u.following.includes(user.username)) : []),
    [allUsers, user],
  );
  const targetId = user?.id || user?.username || '';
  const mutualCount = useMemo(
    () => following.filter((u) => profileFollowingNames.includes(u)).length,
    [following, profileFollowingNames],
  );
  const isFriend = Boolean(session && user && following.includes(user.username) && profileFollowingNames.includes(session.username));
  const requestPermission = user?.friendRequestPermission || 'everyone';
  const canRequest = Boolean(!mine && session && !isFriend && !sentRequest && !receivedRequest && requestPermission !== 'nobody' && (requestPermission !== 'friends_of_friends' || mutualCount >= 1));
  const messagePermission = user?.messagePermission || 'everyone';
  const canMessage = Boolean(!mine && session && (messagePermission === 'everyone' || (messagePermission === 'friends' && isFriend) || (messagePermission === 'friends_of_friends' && (isFriend || mutualCount >= 1))));
  const isPinned = Boolean(user && pinnedUsers.includes(user.username));

  useEffect(() => {
    if (!user || !session?.username || mine) return;
    let alive = true;
    (async () => {
      const tId = user.id || user.username;
      const [toTarget, toMe] = await Promise.all([
        getFriendRequests(tId).catch(() => ({})),
        getFriendRequests(session.id || session.username).catch(() => ({})),
      ]);
      if (!alive) return;
      setSentRequest(Boolean(toTarget?.[session.username]));
      setReceivedRequest(toMe?.[user.username] || null);
    })();
    return () => { alive = false; };
  }, [user?.id, user?.username, session?.username, session?.id, mine]);

  useEffect(() => {
    if (!editOpen) return;
    const scrollY = window.scrollY;
    const { body } = document;
    const prev = { overflow: body.style.overflow, position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width };
    body.style.overflow = 'hidden';
    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (dirtyRef.current && !window.confirm('You have unsaved changes. Close without saving?')) return;
      setEditOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      Object.assign(body.style, prev);
      window.scrollTo(0, scrollY);
    };
  }, [editOpen]);

  const openEditModal = () => {
    setEditForm({
      name: user.name || '',
      bio: user.bio || '',
      work: user.work || '',
      education: user.education || '',
      city: user.city || '',
      website: user.website || '',
      friendRequestPermission: user.friendRequestPermission || 'everyone',
      messagePermission: user.messagePermission || 'everyone',
    });
    setEditAvatar(user.avatar || '');
    setEditCover(user.cover || '');
    editInitialRef.current = JSON.stringify({ name: user.name || '', bio: user.bio || '', work: user.work || '', education: user.education || '', city: user.city || '', website: user.website || '', friendRequestPermission: user.friendRequestPermission || 'everyone', messagePermission: user.messagePermission || 'everyone', avatar: user.avatar || '', cover: user.cover || '' });
    setEditMsg('');
    setEditErr('');
    setPreviewOpen(false);
    setEditOpen(true);
  };

  // Downscale large phone photos before upload so cover/avatar uploads do not
  // time out on ImgBB. Falls back to the original file on any failure.
  const resizeForUpload = async (rawFile, maxDim) => {
    try {
      const bitmap = await createImageBitmap(rawFile, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(rawFile));
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      if (scale >= 1) { bitmap.close?.(); return rawFile; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.87));
      if (!blob) return rawFile;
      const name = rawFile.name.replace(/\.[^.]+$/, '') || (kind_isAvatar(maxDim) ? 'avatar' : 'cover');
      return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
    } catch { return rawFile; }
    function kind_isAvatar(dim) { return dim <= 1080; }
  };

  const handleUpload = async (file, kind) => {
    if (!file) return;
    setEditBusy(kind); setEditErr(''); setEditMsg('');
    try {
      const prepared = await resizeForUpload(file, kind === 'cover' ? 1920 : 1080);
      const url = await uploadImage(prepared, {
        operation: kind === 'cover' ? 'cover_upload' : 'avatar_upload',
        userId: user?.id || session?.id || '',
      });
      if (kind === 'avatar') setEditAvatar(url); else setEditCover(url);
      // Apply immediately for real accounts: uploading used to require a
      // second Save tap, which made successful uploads look like failures.
      let saved = true;
      if (user?.id && !String(user.id).startsWith('seed-')) {
        try {
          await patchUser(user.id, kind === 'avatar' ? { avatar: url } : { cover: url }, { throwOnError: true });
          setUser((u) => ({ ...u, [kind]: url }));
          if (kind === 'avatar' && mine && session) setSession({ ...session, avatar: url });
          try {
            const snap = JSON.parse(editInitialRef.current || '{}');
            snap[kind] = url;
            editInitialRef.current = JSON.stringify(snap);
          } catch {}
        } catch {
          saved = false;
        }
      }
      setEditMsg(saved
        ? (kind === 'avatar' ? 'Profile photo updated.' : 'Cover photo updated.')
        : 'Photo uploaded, but could not be saved yet. Tap Save changes to try again.');
      if (!saved) setEditErr('Photo uploaded, but could not be saved yet. Tap Save changes to try again.');
    } catch (err) {
      setEditErr(err?.message || 'We could not upload your photo. Please try again.');
    } finally { setEditBusy(''); }
  };

  const saveInlineProfile = async (e) => {
    e.preventDefault();
    setEditBusy('save'); setEditErr(''); setEditMsg('');
    try {
      const patch = {
        name: editForm.name.trim(),
        bio: editForm.bio.trim(),
        work: editForm.work.trim(),
        education: editForm.education.trim(),
        city: editForm.city.trim(),
        website: editForm.website.trim(),
        friendRequestPermission: editForm.friendRequestPermission || 'everyone',
        messagePermission: editForm.messagePermission || 'everyone',
        avatar: editAvatar,
        cover: editCover,
      };
      if (user.id && !String(user.id).startsWith('seed-')) {
        await patchUser(user.id, patch, { throwOnError: true });
      }
      setUser((u) => ({ ...u, ...patch }));
      if (mine && session) setSession({ ...session, name: patch.name, avatar: patch.avatar });
      setEditMsg('Profile updated successfully!');
      setTimeout(() => setEditOpen(false), 700);
    } catch (err) {
      const hasCoverChange = editCover !== (user.cover || '');
      setEditErr(
        hasCoverChange
          ? "We couldn't save your cover photo. Please try again."
          : (err?.message ? "We couldn't save your profile changes. Please try again." : 'Could not save. Please try again.'),
      );
    } finally { setEditBusy(''); }
  };

  const handleTogglePin = (postId) => {
    const next = String(pinnedId) === String(postId) ? '' : String(postId);
    setPinnedId(setPinnedPostId(user.username, next));
  };

  const handleAddFriend = async () => {
    if (!session || !user) return;
    setSentRequest(true);
    try {
      await sendFriendRequest(targetId, { username: session.username, name: session.name });
      pushNotification(targetId, { type: 'friend_request', fromName: session.name, fromUsername: session.username, createdAt: Date.now() });
    } catch { setSentRequest(false); }
  };
  const handleCancelRequest = async () => {
    if (!session || !user) return;
    setMenuOpen(false);
    setSentRequest(false);
    try { await deleteFriendRequest(targetId, session.username); } catch { setSentRequest(true); }
  };
  const handleConfirmRequest = async () => {
    if (!session || !user) return;
    try {
      if (!following.includes(user.username)) toggleFollowing(user.username);
      const theirs = Array.isArray(user.following) ? user.following : [];
      if (!theirs.includes(session.username)) await patchUser(targetId, { following: [...new Set([...theirs, session.username])] });
      await deleteFriendRequest(session.id || session.username, user.username);
      pushNotification(targetId, { type: 'friend_request_accepted', fromName: session.name, fromUsername: session.username, createdAt: Date.now() });
    } catch {}
    setReceivedRequest(null);
  };
  const handleDeleteRequest = async () => {
    if (!session || !user) return;
    setReceivedRequest(null);
    try { await deleteFriendRequest(session.id || session.username, user.username); } catch {}
  };
  const handleUnfriend = async () => {
    if (!session || !user) return;
    setMenuOpen(false);
    if (following.includes(user.username)) toggleFollowing(user.username);
    const theirs = Array.isArray(user.following) ? user.following : [];
    try { await patchUser(targetId, { following: theirs.filter((u) => u !== session.username) }); } catch {}
  };
  const handleBlock = () => {
    if (!session || !user) return;
    setMenuOpen(false);
    toggleMuteAuthor(user.username, session.id);
    if (following.includes(user.username)) toggleFollowing(user.username);
    router.push('/');
  };

  const copyProfileLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  if (notFound) {
    return (
      <main className="single-col">
        <section className="glass-card text-center">
          <h1 className="text-[22px] font-extrabold text-[var(--g900)]">User not found</h1>
          <p className="mt-1 text-[14px] text-[var(--ink3)]">@{username} There is no profile with this name.</p>
          <Link href="/friends" className="primary-btn mt-4">View friends</Link>
        </section>
      </main>
    );
  }

  if (!user) {
    return <main className="single-col"><div className="skeleton" style={{ minHeight: 240 }} /></main>;
  }

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <Link href="/" className="mb-3 inline-block text-[14px] font-bold text-[var(--g700)]">← Back to newsfeed</Link>

        {/* Facebook-style Profile Hero Card */}
        <section className="glass-card p-0! overflow-hidden mb-4">
          <div
            className="profile-cover relative"
            style={user.cover ? { backgroundImage: `url(${user.cover})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
          >
            {mine && (
              <button type="button" className="cover-edit-btn" onClick={openEditModal}>
                <Camera size={15} /> Change cover
              </button>
            )}
          </div>

          <div className="relative -mt-6 mb-2 px-5 flex flex-wrap items-start gap-x-3 gap-y-2 max-[680px]:-mt-3 max-[680px]:px-3">
            <Avatar name={user.name} src={user.avatar} size={84} />
            <div className="profile-info-text profile-id-col min-w-0">
              <h1 className="profile-name flex items-baseline gap-1.5 text-[20px] leading-[1.15] font-extrabold">
                <span className="min-w-0">{user.name}</span>
                {presence && (
                  <span
                    className={`profile-presence ${isOnline(presence) ? 'is-online' : ''}`}
                    role="img"
                    aria-label={isOnline(presence) ? 'Active now' : `Last active ${timeAgo(presence.lastSeen || Date.now())}`}
                    title={isOnline(presence) ? 'Active now' : `Last active ${timeAgo(presence.lastSeen || Date.now())}`}
                  />
                )}
              </h1>
              <p className="mt-[1px] text-[12.5px] leading-snug text-[var(--ink3)]">@{user.username}</p>
              {user.bio && <p className="profile-bio">{user.bio}</p>}
            </div>

            <div className="profile-actions flex flex-wrap gap-2 self-end shrink-0">
              {mine ? (
                <>
                  <button type="button" className="profile-action-btn" onClick={openEditModal}>
                    <Pencil size={15} /> Edit profile
                  </button>
                  <button
                    type="button"
                    className={`profile-action-btn ${isAnonymousSession(session) ? 'is-on' : ''}`}
                    disabled={anonBusy}
                    onClick={async () => { setAnonBusy(true); await setAnonymousMode(!isAnonymousSession(session)); setAnonBusy(false); }}
                    title="Turn anonymous mode on/off"
                  >
                    {anonBusy ? <Loader2 size={15} className="animate-spin" /> : <><EyeOff size={15} /> {isAnonymousSession(session) ? 'Turn off anonymous' : 'Anonymous mode'}</>}
                  </button>
                </>
              ) : (
                <>
                  {receivedRequest ? (
                    <>
                      <button type="button" className="primary-btn" onClick={handleConfirmRequest}>
                        <UserCheck size={16} /> Confirm
                      </button>
                      <button type="button" className="chip-btn" onClick={handleDeleteRequest}>Delete</button>
                    </>
                  ) : sentRequest ? (
                    <button type="button" className="profile-action-btn" onClick={handleCancelRequest} aria-label="Cancel friend request">
                      <UserCheck size={16} /> Request Sent
                    </button>
                  ) : isFriend ? (
                    <button type="button" className="profile-action-btn" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen}>
                      <UserCheck size={16} /> Friends
                    </button>
                  ) : canRequest ? (
                    <button type="button" className="primary-btn" onClick={handleAddFriend}>
                      <UserPlus size={16} /> Add Friend
                    </button>
                  ) : null}
                  {canMessage && (
                    <Link href={`/messages/${user.username}`} className="chip-btn">
                      <MessageSquare size={15} /> Message
                    </Link>
                  )}
                  <div
                    className="profile-menu-wrap"
                    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMenuOpen(false); }}
                  >
                    <button type="button" className="chip-btn !px-3" onClick={() => setMenuOpen((v) => !v)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="More options">
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpen && (
                      <div className="profile-more-menu profile-action-menu" role="menu" aria-label="More actions">
                        <button type="button" role="menuitem" className="profile-more-item" onClick={() => { toggleFollowing(user.username); setMenuOpen(false); }}>
                          {isFollowing ? 'Unfollow' : 'Follow'}
                        </button>
                        {sentRequest && (
                          <button type="button" role="menuitem" className="profile-more-item" onClick={handleCancelRequest}>Cancel Request</button>
                        )}
                        {isFriend && (
                          <button type="button" role="menuitem" className="profile-more-item" onClick={handleUnfriend}>Unfriend</button>
                        )}
                        <button type="button" role="menuitem" className="profile-more-item" onClick={() => { togglePinnedUser(user.username); setMenuOpen(false); }}>
                          {isPinned ? 'Unpin from shortcuts' : 'Pin to shortcuts'}
                        </button>
                        <button type="button" role="menuitem" className="profile-more-item" onClick={handleBlock}>Block</button>
                        <button type="button" role="menuitem" className="profile-more-item" onClick={() => { copyProfileLink(); setMenuOpen(false); }}>Copy profile link</button>
                      </div>
                    )}
                  </div>
                </>
              )}
              {mine && (
                <button type="button" className="chip-btn !px-3" onClick={copyProfileLink} title="Copy profile link">
                  {copiedLink ? <Check size={15} className="text-[var(--g700)]" /> : <Link2 size={15} />}
                </button>
              )}
            </div>
          </div>

          <div className="px-5 pb-3.5">
            <div className="profile-stats mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[13px] text-[var(--ink3)]">
              <button type="button" className="profile-stat-btn" onClick={() => setTab('posts')}><b>{fmt(posts?.length || 0)}</b> Posts</button>
              <span aria-hidden="true">·</span>
              <button type="button" className="profile-stat-btn" onClick={() => goFriends('friends-followers')}><b>{fmt(followerUsers.length)}</b> Followers</button>
              <span aria-hidden="true">·</span>
              <button type="button" className="profile-stat-btn" onClick={() => goFriends('friends-following')}><b>{fmt(followingUsers.length)}</b> Following</button>
            </div>
          </div>

          {/* Profile Tabs */}
          <div className="profile-nav" role="tablist" aria-label="Profile sections" onKeyDown={onTabKeyDown}>
            {[
              { id: 'posts', label: 'Posts' },
              { id: 'about', label: 'About' },
              { id: 'friends', label: 'Friends' },
              { id: 'photos', label: `Photos (${fmt(photos.length)})` },
            ].map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`profile-tab ${tab === id ? 'is-active' : ''}`}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
            <div
              className="profile-more-wrap"
              onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setMoreOpen(false); }}
            >
              <button
                type="button"
                className={`profile-tab ${tab === 'followers' ? 'is-active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
              >
                More <ChevronDown size={15} strokeWidth={2.4} />
              </button>
              {moreOpen && (
                <div className="profile-more-menu" role="menu" aria-label="More profile sections">
                  <button
                    type="button"
                    role="menuitem"
                    className="profile-more-item"
                    onClick={() => { setMoreOpen(false); goFriends('friends-followers'); }}
                  >
                    Followers <span>{fmt(followerUsers.length)}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Tab: Posts */}
        {tab === 'posts' && (
          <>
            {mine && (
              <Composer onPosted={(p) => setPosts((ps) => [p, ...(ps || [])])} />
            )}
            {posts === null ? (
              <div className="skeleton" />
            ) : sortedPosts.length === 0 ? (
              <section className="glass-card text-center"><p className="font-semibold text-[var(--ink3)]">No posts yet.</p></section>
            ) : (
              sortedPosts.map((p, i) => (
                <PostCard
                  key={p.id}
                  post={p}
                  index={i}
                  isPinned={String(p.id) === String(pinnedId)}
                  onTogglePin={mine ? handleTogglePin : undefined}
                  onDeletePost={(id) => setPosts((ps) => (ps || []).filter((x) => x.id !== id))}
                  onSharedPost={(sp) => { if (mine) setPosts((ps) => [sp, ...(ps || [])]); }}
                />
              ))
            )}
          </>
        )}

        {/* Tab: About */}
        {tab === 'about' && (
          <section className="glass-card grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-extrabold text-[var(--g900)]">About</h2>
              {mine && <button type="button" className="chip-btn !py-1.5" onClick={openEditModal}><Pencil size={14} /> Edit</button>}
            </div>
            <div className="grid gap-2.5 text-[14.5px] text-[var(--ink2)]">
              <p className="flex items-center gap-2.5"><Briefcase size={17} className="text-[var(--g700)]" /> {user.work || 'No workplace added yet'}</p>
              <p className="flex items-center gap-2.5"><GraduationCap size={17} className="text-[var(--g700)]" /> {user.education || 'No education information added yet'}</p>
              <p className="flex items-center gap-2.5"><MapPin size={17} className="text-[var(--g700)]" /> {user.city || 'No city added yet'}</p>
              <p className="flex items-center gap-2.5">
                <Link2 size={17} className="text-[var(--g700)]" />
                {user.website ? <a href={user.website.startsWith('http') ? user.website : `https://${user.website}`} target="_blank" rel="noreferrer" className="font-bold text-[var(--g700)] hover:underline">{user.website}</a> : 'No website'}
              </p>
              <h3 className="mt-2 text-[15px] font-bold text-[var(--g900)]">Profile transparency</h3>
              <p className="flex items-center gap-2.5"><CalendarDays size={17} className="text-[var(--g700)]" /> Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US') : 'Merit. member'}</p>
            </div>
          </section>
        )}

        {/* Tab: Photos */}
        {tab === 'photos' && (
          <section className="glass-card">
            <h2 className="mb-3 text-[18px] font-extrabold text-[var(--g900)]">Photos</h2>
            {photos.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-[var(--ink3)]">No photos posted yet.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {photos.map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    className="group relative aspect-square overflow-hidden rounded-xl bg-[#eef3ef]"
                    onClick={() => setLightbox(ph.url)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ph.url} alt={ph.text || 'Photo'} className="h-full w-full object-cover transition group-hover:scale-105" />
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Followers */}
        {(tab === 'friends' || tab === 'followers') && (
          <section id="friends-followers" className="glass-card">
            <h2 className="mb-3 text-[18px] font-extrabold text-[var(--g900)]">Followers ({fmt(followerUsers.length)})</h2>
            {followerUsers.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-[var(--ink3)]">No followers yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {followerUsers.map((u) => (
                  <Link key={u.username} href={`/profile/${u.username}`} className="choice-account-row">
                    <Avatar name={u.name} src={u.avatar} size={42} />
                    <span className="min-w-0">
                      <b className="block truncate text-[14.5px] text-[var(--ink)]">{u.name}</b>
                      <small className="block truncate text-[12px] text-[var(--ink3)]">@{u.username}</small>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tab: Following */}
        {(tab === 'friends' || tab === 'following') && (
          <section id="friends-following" className="glass-card">
            <h2 className="mb-3 text-[18px] font-extrabold text-[var(--g900)]">Following ({fmt(followingUsers.length)})</h2>
            {followingUsers.length === 0 ? (
              <p className="py-6 text-center text-[14px] text-[var(--ink3)]">Not following anyone yet.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {followingUsers.map((u) => (
                  <Link key={u.username} href={`/profile/${u.username}`} className="choice-account-row">
                    <Avatar name={u.name} src={u.avatar} size={42} />
                    <span className="min-w-0">
                      <b className="block truncate text-[14.5px] text-[var(--ink)]">{u.name}</b>
                      <small className="block truncate text-[12px] text-[var(--ink3)]">@{u.username}</small>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
      <RightPanel />

      {/* Photo Lightbox */}
      {lightbox && (
        <div className="content-overlay" onClick={() => setLightbox('')} role="dialog" aria-modal="true" aria-label="View photo">
          <div className="relative max-w-3xl" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="content-close !bg-white/90 !-top-3 !-right-3" onClick={() => setLightbox('')} aria-label="Close"><X size={18} /></button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={lightbox} alt="Full photo" className="max-h-[82vh] w-auto rounded-2xl shadow-2xl" />
          </div>
        </div>
      )}

      {/* Profile Editor (portal: viewport-centered full-screen workspace) */}
      {editOpen && createPortal(
        <div className="edit-profile-overlay" role="dialog" aria-modal="true" aria-label="Edit profile" onClick={closeEditor}>
          <form className="edit-profile-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveInlineProfile}>
            <div className="edit-profile-head">
              <div className="edit-profile-head-left">
                <button type="button" className="content-close static!" onClick={closeEditor} aria-label="Close editor"><X size={20} /></button>
                <div>
                  <h3>Edit profile</h3>
                  <span className="edit-profile-unsaved">{isDirty ? 'Unsaved changes' : 'Changes are saved'}</span>
                </div>
              </div>
              <div className="edit-profile-head-right">
                <button type="button" className="chip-btn ep-preview-toggle" onClick={() => setPreviewOpen((v) => !v)} aria-expanded={previewOpen}>Preview</button>
                <button type="submit" className="primary-btn" disabled={!isDirty || editBusy === 'save'}>
                  {editBusy === 'save' ? <><Loader2 size={16} className="animate-spin" /> Saving...</> : 'Save changes'}
                </button>
              </div>
            </div>

            <div className={`edit-profile-layout ${previewOpen ? 'preview-open' : ''}`}>
              <nav className="edit-profile-nav" aria-label="Profile editor sections">
                {[
                  ['ep-sec-photos', 'Profile photos'],
                  ['ep-sec-basic', 'Basic information'],
                  ['ep-sec-intro', 'Intro'],
                  ['ep-sec-work', 'Work & education'],
                  ['ep-sec-links', 'Social links'],
                ].map(([id, label]) => (
                  <button key={id} type="button" onClick={() => scrollToEpSection(id)}>{label}</button>
                ))}
                <p className="ep-nav-note">Joined {user.createdAt ? new Date(user.createdAt).toLocaleDateString('en-US') : 'Merit. member'}</p>
              </nav>

              <div className="edit-profile-body">
                <section id="ep-sec-photos" className="edit-profile-section">
                  <h4>Profile photos</h4>
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar name={editForm.name || user.name} src={editAvatar} size={64} />
                    <label className="upload-label">
                      {editBusy === 'avatar' ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />} Profile photo
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')} />
                    </label>
                    <label className="upload-label">
                      {editBusy === 'cover' ? <Loader2 size={15} className="animate-spin" /> : <ImageIcon size={15} />} Cover photo
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'cover')} />
                    </label>
                  </div>
                </section>

                <section id="ep-sec-basic" className="edit-profile-section">
                  <h4>Basic information</h4>
                  <label className="field-label">Name
                    <input autoFocus className="field-input" value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} required maxLength={40} />
                  </label>
                  <label className="field-label">Bio
                    <textarea className="field-input" rows={3} maxLength={200} value={editForm.bio} onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))} placeholder="Write a short introduction..." />
                    <span className="ep-field-hint">{editForm.bio.length}/200</span>
                  </label>
                  <label className="field-label">Who can send you friend requests?
                    <select className="field-input" value={editForm.friendRequestPermission || 'everyone'} onChange={(e) => setEditForm((f) => ({ ...f, friendRequestPermission: e.target.value }))}>
                      <option value="everyone">Everyone</option>
                      <option value="friends_of_friends">Friends of friends</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </label>
                  <label className="field-label">Who can message you?
                    <select className="field-input" value={editForm.messagePermission || 'everyone'} onChange={(e) => setEditForm((f) => ({ ...f, messagePermission: e.target.value }))}>
                      <option value="everyone">Everyone</option>
                      <option value="friends">Friends</option>
                      <option value="friends_of_friends">Friends of friends</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </label>
                </section>

                <section id="ep-sec-intro" className="edit-profile-section">
                  <h4>Intro</h4>
                  <label className="field-label">Current city
                    <input className="field-input" maxLength={60} value={editForm.city} onChange={(e) => setEditForm((f) => ({ ...f, city: e.target.value }))} placeholder="e.g. Dhaka, Bangladesh" />
                  </label>
                </section>

                <section id="ep-sec-work" className="edit-profile-section">
                  <h4>Work &amp; education</h4>
                  <label className="field-label">Workplace / occupation
                    <input className="field-input" maxLength={80} value={editForm.work} onChange={(e) => setEditForm((f) => ({ ...f, work: e.target.value }))} placeholder="e.g. Software Engineer, Dhaka" />
                  </label>
                  <label className="field-label">Educational institution
                    <input className="field-input" maxLength={80} value={editForm.education} onChange={(e) => setEditForm((f) => ({ ...f, education: e.target.value }))} placeholder="e.g. Dhaka University" />
                  </label>
                </section>

                <section id="ep-sec-links" className="edit-profile-section">
                  <h4>Social links</h4>
                  <label className="field-label">Website
                    <input className="field-input" maxLength={120} value={editForm.website} onChange={(e) => setEditForm((f) => ({ ...f, website: e.target.value }))} placeholder="https://..." />
                  </label>
                </section>

                {editMsg && <p className="form-ok">{editMsg}</p>}
                {editErr && <p className="form-error">{editErr}</p>}
              </div>

              <aside className="edit-profile-preview" aria-label="Live profile preview">
                <div className="ep-preview-label">Live preview</div>
                <div className="ep-preview-card">
                  <div className="ep-preview-cover" style={editCover ? { backgroundImage: `url(${editCover})` } : undefined} />
                  <div className="ep-preview-head">
                    <Avatar name={editForm.name || user.name} src={editAvatar} size={56} />
                    <div className="min-w-0">
                      <b>{editForm.name || 'Your name'}</b>
                      <span>@{user.username}</span>
                    </div>
                  </div>
                  {editForm.bio.trim() && <p className="ep-preview-bio">{editForm.bio}</p>}
                  <div className="ep-preview-meta">
                    {editForm.city.trim() && <span>{editForm.city}</span>}
                    {editForm.work.trim() && <span>{editForm.work}</span>}
                    {editForm.education.trim() && <span>{editForm.education}</span>}
                  </div>
                  <div className="ep-preview-stats"><b>{fmt(posts?.length || 0)}</b> Posts</div>
                </div>
              </aside>
            </div>

            <div className="edit-profile-foot">
              <button type="button" className="chip-btn" onClick={closeEditor}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={!isDirty || editBusy === 'save'}>
                {editBusy === 'save' ? <><Loader2 size={16} className="animate-spin" /> Saving...</> : 'Save changes'}
              </button>
            </div>
          </form>
        </div>,
        document.body,
      )}
    </div>
  );
}
