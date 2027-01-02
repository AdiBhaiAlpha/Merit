'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, EyeOff, Globe, Link2, Loader2, Lock,
  MessageCircle, MoreHorizontal, Pin, Repeat2, Send, Share2, ThumbsDown, ThumbsUp, Trash2, Users, VolumeX, X,
} from 'lucide-react';
import { extractTopics, markPostSeen, recordSignal } from '@/lib/signals';
import Avatar from './Avatar';
import MediaImage from './MediaImage';
import Reveal from './Reveal';
import ReactionsModal from './ReactionsModal';
import ShareModal from './ShareModal';
import { REACTIONS, ReactionIcon, ReactionSummary } from './icons';
import {
  addComment, deleteComment, deletePost, getComments, getLocalComments, patchComment, patchPost,
  pushNotification, saveLocalComments,
} from '@/lib/db';
import { enqueueAction } from '@/lib/offline/queue';
import { ANONYMOUS_NAME, isAnonymousSession, timeAgo, useSession } from '@/lib/client';
import {
  formatCount, toggleMuteAuthor, toggleSavedPost, usePrefs, useSavedPosts,
} from '@/lib/preferences';

const reactionLabel = (t) => REACTIONS.find((r) => r.type === t)?.label || 'Like';

function loadMyReaction(postId) {
  try { return JSON.parse(localStorage.getItem('deshbook-my-reactions') || '{}')[postId] || null; }
  catch { return null; }
}
function saveMyReaction(postId, type) {
  try {
    const map = JSON.parse(localStorage.getItem('deshbook-my-reactions') || '{}');
    if (type) map[postId] = type; else delete map[postId];
    localStorage.setItem('deshbook-my-reactions', JSON.stringify(map));
  } catch {}
}

function mergeCommentsList(existing = [], incoming = []) {
  const byKey = new Map();
  const keyOf = (c) => c.id || c._tempId || `${c.username}:${c.createdAt}:${c.text}`;
  [...incoming, ...existing].forEach((c) => {
    const k = keyOf(c);
    if (!byKey.has(k)) byKey.set(k, c);
  });
  return [...byKey.values()].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function AudienceBadge({ audience }) {
  if (!audience || audience === 'public') return <Globe size={12} title="Public" aria-label="Public" />;
  if (audience === 'friends') return <Users size={12} title="Friends" aria-label="Friends" />;
  if (audience === 'only_me') return <Lock size={12} title="Only me" aria-label="Only me" />;
  return null;
}

export default function PostCard({
  post,
  index = 0,
  priorityMedia,
  reason = '',
  refreshId = 0,
  isPinned = false,
  onHidePost,
  onSharedPost,
  onDeletePost,
  onTogglePin,
  defaultShowComments = false,
}) {
  const session = useSession();
  const prefs = usePrefs();
  const savedIds = useSavedPosts();
  const router = useRouter();
  const pathname = usePathname();
  const myKey = session?.username || '';
  const fmt = useCallback((n) => formatCount(n, prefs.numberFormat), [prefs.numberFormat]);

  const requireLogin = () => {
    if (session) return false;
    router.push(`/login?next=${encodeURIComponent(pathname || '/')}`);
    return true;
  };

  const [reactions, setReactions] = useState(post.reactions || {});
  const [myReaction, setMyReaction] = useState(null);
  const [burst, setBurst] = useState(null);
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [zoom, setZoom] = useState(1);
  const pinchRef = useRef(null);
  const [comments, setComments] = useState(post.comments || []);
  const [commentsCount, setCommentsCount] = useState(
    Math.max(post.comments?.length || 0, post.commentsCount || 0),
  );
  const [showComments, setShowComments] = useState(defaultShowComments);
  const [loadingComments, setLoadingComments] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [commentError, setCommentError] = useState('');
  const [commentNotice, setCommentNotice] = useState('');
  const [shares, setShares] = useState(post.shares || 0);
  const [sharedToast, setSharedToast] = useState('');
  const [sending, setSending] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [reactionsModalOpen, setReactionsModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedMenu, setCopiedMenu] = useState(false);

  const cardRef = useRef(null);
  const inputRef = useRef(null);
  const menuRef = useRef(null);
  const dwellStart = useRef(0);
  const mountedRef = useRef(true);

  const isSaved = savedIds.includes(String(post.id));
  const isOwner = Boolean(
    session && (
      (post.ownerId && post.ownerId === session.id) ||
      (post.authorId && post.authorId === session.id) ||
      (!post.isAnonymous && post.username && post.username.toLowerCase() === session.username?.toLowerCase())
    ),
  );

  // Keep local state in sync when post prop changes
  useEffect(() => {
    setReactions(post.reactions || {});
    setShares(post.shares || 0);
    setComments(post.comments || []);
    setCommentsCount(Math.max(post.comments?.length || 0, post.commentsCount || 0));
  }, [post.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // Load accurate comment count on mount for all posts (RTDB + local/seed fallback)
  useEffect(() => {
    if (!post.id) return;
    let alive = true;
    getComments(post.id).then((cs) => {
      if (!alive || !Array.isArray(cs) || cs.length === 0) return;
      setComments((prev) => mergeCommentsList(prev, cs));
      setCommentsCount((n) => Math.max(n, cs.length));
    }).catch(() => {});
    return () => { alive = false; };
  }, [post.id]);

  // Dwell + Seen tracking: teaches the algorithm AND ensures next refresh rotates seen posts!
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const topics = extractTopics(post.text || '');
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          dwellStart.current = Date.now();
          markPostSeen(post.id, refreshId);
        } else if (dwellStart.current) {
          recordSignal('dwell', {
            ms: Date.now() - dwellStart.current,
            author: post.username,
            topics,
            hasImage: !!post.image,
            postId: post.id,
            refreshId,
          });
          dwellStart.current = 0;
        }
      });
    }, { threshold: 0.45 });
    io.observe(el);
    return () => {
      io.disconnect();
      if (dwellStart.current) {
        recordSignal('dwell', {
          ms: Date.now() - dwellStart.current,
          author: post.username,
          topics,
          hasImage: !!post.image,
          postId: post.id,
          refreshId,
        });
      }
    };
  }, [post.id, post.username, post.text, post.image, refreshId]);

  // Close post ⋯ menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  // Reaction picker timers
  const [pickerOpen, setPickerOpen] = useState(false);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  const pressTimer = useRef(null);
  const suppressClick = useRef(false);

  const clearTimers = () => { clearTimeout(openTimer.current); clearTimeout(closeTimer.current); clearTimeout(pressTimer.current); };
  const openPicker = () => { clearTimeout(closeTimer.current); setPickerOpen(true); };
  const scheduleOpen = () => { clearTimeout(closeTimer.current); clearTimeout(openTimer.current); openTimer.current = setTimeout(() => setPickerOpen(true), 450); };
  const scheduleClose = () => { clearTimeout(openTimer.current); clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setPickerOpen(false), 280); };

  const handleLikeClick = () => {
    if (suppressClick.current) { suppressClick.current = false; return; }
    // Click always reacts (Facebook behaviour), even if hover opened the
    // picker; picking an icon afterwards simply changes the reaction.
    setPickerOpen(false);
    chooseReaction(myReaction || 'like');
  };
  const handlePick = (type) => { setPickerOpen(false); chooseReaction(type); };

  useEffect(() => () => clearTimers(), []);
  useEffect(() => { setMyReaction(loadMyReaction(post.id)); }, [post.id]);

  // Fetch comments when section opens (merges safely without overwriting pending ones!)
  useEffect(() => {
    if (!showComments) return;
    let alive = true;
    setLoadingComments(true);
    getComments(post.id)
      .then((cs) => {
        if (!alive) return;
        setComments((prev) => mergeCommentsList(prev, cs));
        setCommentsCount((n) => Math.max(n, cs.length));
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoadingComments(false); });
    return () => { alive = false; };
  }, [showComments, post.id]);

  const chooseReaction = async (type) => {
    if (requireLogin()) return;
    const anon = isAnonymousSession(session);
    const reactKey = anon ? (session.anonymousId || 'anonymous') : myKey;
    const next = { ...reactions };
    const mine = myReaction === type ? null : type;
    if (mine) next[reactKey] = type; else delete next[reactKey];
    setReactions(next);
    setMyReaction(mine);
    saveMyReaction(post.id, mine);
    if (mine) {
      setBurst(mine);
      setTimeout(() => setBurst(null), 650);
      recordSignal('reaction', {
        reactionType: mine,
        author: post.username,
        topics: extractTopics(post.text || ''),
        postId: post.id,
        text: post.text || '',
      });
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueAction({ type: 'reactions', userId: myKey, payload: { postId: post.id, reactions: next } }).catch(() => {});
      return;
    }
    await patchPost(post.id, { reactions: next });
    if (mine && !post.isAnonymous && post.username && post.username !== myKey) {
      pushNotification(post.authorId || post.username, {
        type: 'reaction', reaction: mine, postId: post.id,
        fromName: anon ? ANONYMOUS_NAME : (session?.name || ''),
        fromUsername: anon ? 'anonymous' : myKey,
        createdAt: Date.now(), read: false,
      });
    }
  };

  const toggleComments = () => {
    if (showComments) {
      setShowComments(false);
      return;
    }
    setShowComments(true);
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const submitComment = async (e) => {
    e?.preventDefault?.();
    if (requireLogin()) return;
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setCommentError('');
    setCommentNotice('');
    const anon = isAnonymousSession(session);
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      authorName: anon ? ANONYMOUS_NAME : (session?.name || session?.username || 'User'),
      username: anon ? 'anonymous' : myKey,
      avatar: anon ? '' : (session?.avatar || ''),
      isAnonymous: anon,
      ownerId: session?.id || '',
      text,
      createdAt: Date.now(),
      likes: {},
      ...(replyTo ? { replyToId: replyTo.id || '', replyToName: replyTo.authorName || '' } : {}),
    };
    const optimistic = { ...payload, _tempId: tempId, _pending: true };

    setComments((cs) => [...cs, optimistic]);
    setCommentsCount((n) => n + 1);
    setDraft('');
    setReplyTo(null);

    try {
      const saved = await addComment(post.id, payload);
      if (!mountedRef.current) return;
      const updated = comments
        .map((c) => (c._tempId === tempId ? { ...saved, _pending: false } : c));
      const hasSaved = updated.some((c) => c.id && c.id === saved.id);
      setComments((cs) => {
        const nextList = cs.map((c) => (c._tempId === tempId ? { ...saved, _pending: false } : c));
        return nextList;
      });
      const finalCount = hasSaved ? Math.max(commentsCount, updated.length) : comments.length + 1;
      patchPost(post.id, { commentsCount: finalCount }).catch(() => {});
      recordSignal('comment', {
        author: post.username,
        topics: extractTopics(post.text || ''),
        postId: post.id,
        text,
      });
      if (!post.isAnonymous && post.username && post.username !== myKey) {
        pushNotification(post.authorId || post.username, {
          type: replyTo ? 'reply' : 'comment',
          postId: post.id,
          text: text.slice(0, 120),
          fromName: anon ? ANONYMOUS_NAME : (session?.name || ''),
          fromUsername: anon ? 'anonymous' : myKey,
          createdAt: Date.now(),
          read: false,
        });
      }
      // Notify mentioned users (@username)
      const mentions = [...new Set([...text.matchAll(/@([a-zA-Z0-9_]{2,24})/g)].map((m) => m[1]))];
      mentions.forEach((u) => {
        if (u.toLowerCase() !== myKey.toLowerCase() && u.toLowerCase() !== (post.username || '').toLowerCase()) {
          pushNotification(u, {
            type: 'mention',
            postId: post.id,
            text: text.slice(0, 120),
            fromName: anon ? ANONYMOUS_NAME : (session?.name || ''),
            fromUsername: anon ? 'anonymous' : myKey,
            createdAt: Date.now(),
            read: false,
          });
        }
      });
    } catch (err) {
      if (!mountedRef.current) return;
      // Fallback: persist comment locally so the user's words are never lost,
      // AND tell them clearly if cloud sync failed.
      try {
        const localSaved = { id: `local-c-${Date.now()}`, ...payload };
        saveLocalComments(post.id, [...getLocalComments(post.id), localSaved]);
        setComments((cs) => cs.map((c) => (c._tempId === tempId ? localSaved : c)));
        setCommentNotice('Due to an internet or server problem, the comment was saved on this device.');
      } catch {
        setComments((cs) => cs.filter((c) => c._tempId !== tempId));
        setCommentsCount((n) => Math.max(0, n - 1));
        setDraft(text);
        setCommentError(err?.message || 'Could not send the comment. Please try again.');
      }
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  const toggleCommentLike = async (comment) => {
    if (requireLogin()) return;
    if (!comment?.id) return;
    const key = isAnonymousSession(session) ? (session.anonymousId || 'anonymous') : myKey;
    const likes = { ...(comment.likes || {}) };
    if (likes[key]) delete likes[key]; else likes[key] = true;
    setComments((cs) => cs.map((c) => (c.id === comment.id ? { ...c, likes } : c)));
    await patchComment(post.id, comment.id, { likes });
  };

  const removeComment = async (comment) => {
    if (!comment?.id) return;
    if (!window.confirm('Delete this comment?')) return;
    const nextList = comments.filter((c) => c.id !== comment.id);
    setComments(nextList);
    setCommentsCount(nextList.length);
    patchPost(post.id, { commentsCount: nextList.length }).catch(() => {});
    await deleteComment(post.id, comment.id);
  };

  const handleTimelineShared = (savedPost) => {
    const nextShares = shares + 1;
    setShares(nextShares);
    setSharedToast('Shared to your timeline!');
    setTimeout(() => setSharedToast(''), 2600);
    const origId = post.sharedPost?.id || post.id;
    patchPost(origId, { shares: nextShares });
    recordSignal('share', {
      author: post.username,
      topics: extractTopics(post.text || ''),
      postId: origId,
      text: post.text || '',
    });
    const origAuthor = post.sharedPost?.authorId || post.authorId;
    const origUsername = post.sharedPost?.username || post.username;
    if (origUsername && origUsername !== myKey) {
      pushNotification(origAuthor || origUsername, {
        type: 'share',
        postId: origId,
        fromName: isAnonymousSession(session) ? ANONYMOUS_NAME : (session?.name || ''),
        fromUsername: isAnonymousSession(session) ? 'anonymous' : myKey,
        createdAt: Date.now(),
        read: false,
      });
    }
    onSharedPost?.(savedPost);
  };

  const handleLinkCopied = () => {
    setSharedToast('Link copied!');
    setTimeout(() => setSharedToast(''), 2000);
  };

  const hidePost = () => {
    setMenuOpen(false);
    recordSignal('hide', { author: post.username, topics: extractTopics(post.text || ''), postId: post.id });
    setHidden(true);
    onHidePost?.(post.id);
  };

  const giveFeedback = (kind) => {
    setMenuOpen(false);
    const topics = extractTopics(post.text || '');
    recordSignal(kind, { author: post.username, topics, postId: post.id });
    if (kind === 'not_interested') {
      setSharedToast('Got it. We\'ll show fewer posts like this.');
      setTimeout(() => { setHidden(true); onHidePost?.(post.id); }, 900);
    } else {
      setSharedToast('Thanks! We\'ll show more posts like this.');
      setTimeout(() => setSharedToast(''), 2600);
    }
  };

  const muteAuthor = () => {
    setMenuOpen(false);
    if (!post.username) return;
    toggleMuteAuthor(post.username, session?.id);
    setHidden(true);
    onHidePost?.(post.id);
  };

  const handleDeletePost = async () => {
    setMenuOpen(false);
    if (!window.confirm('Permanently delete this post?')) return;
    await deletePost(post.id);
    setHidden(true);
    onDeletePost?.(post.id);
  };

  const copyFromMenu = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/post/${post.id}`);
      setCopiedMenu(true);
      setTimeout(() => { setCopiedMenu(false); setMenuOpen(false); }, 1000);
    } catch {}
  };

  const postImages = Array.isArray(post.images) && post.images.length ? post.images : post.image ? [post.image] : [];
  const mediaItems = [
    ...postImages.map((src, i) => ({
      type: 'image',
      src,
      w: post.imagesMeta?.[i]?.w || (i === 0 ? post.imageWidth || post.width : 0) || 0,
      h: post.imagesMeta?.[i]?.h || (i === 0 ? post.imageHeight || post.height : 0) || 0,
    })),
    ...(Array.isArray(post.videos) ? post.videos.map((v) => (typeof v === 'string' ? { type: 'video', src: v } : { type: 'video', ...v })) : []),
  ];
  // Callers that know the feed order pass priorityMedia explicitly (home feed:
  // first image-bearing post); other lists fall back to the first card.
  const isPriorityMedia = priorityMedia !== undefined ? priorityMedia : index === 0;
  const ts = post.createdAt ? timeAgo(post.createdAt) : '';
  const sharedPost = post.sharedPost || null;
  const shownCommentCount = useMemo(() => Math.max(comments.length, commentsCount), [comments.length, commentsCount]);

  if (hidden) return null;

  return (
    <Reveal delay={Math.min(index * 55, 220)}>
      <article className="post-card" ref={cardRef}>
        {isPinned && (
          <p className="pinned-banner"><Pin size={13} /> Pinned post</p>
        )}

        <div className="flex items-center gap-2.5">
          <Avatar name={post.authorName} src={post.avatar} size={42} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-1.5">
              {post.isAnonymous || post.username === 'anonymous'
                ? <span className="post-author">{post.authorName}</span>
                : <Link href={`/profile/${post.username}`} className="post-author" onClick={() => recordSignal('author_click', { author: post.username })}>{post.authorName}</Link>}
              {sharedPost && <span className="text-[13px] font-medium text-[var(--ink3)]">shared a post</span>}
            </div>
            <small className="mt-[2px] flex items-center gap-1.5 truncate text-[12.5px] text-[var(--ink3)]">
              <span className="post-handle">@{post.username}</span>
              {ts && <Link href={`/post/${post.id}`} className="post-meta-time hover:underline">· {ts}</Link>}
              <span>·</span>
              <AudienceBadge audience={post.audience} />
            </small>
            {reason && <span className="suggested-badge">Suggested · {reason}</span>}
          </div>

          <div className="relative flex items-center gap-1" ref={menuRef}>
            <button
              type="button"
              className="post-menu-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More options"
              aria-expanded={menuOpen}
            >
              <MoreHorizontal size={19} />
            </button>

            {menuOpen && (
              <div className="post-menu-drop" role="menu">
                <button type="button" role="menuitem" onClick={() => { toggleSavedPost(post.id); setMenuOpen(false); }}>
                  {isSaved ? <><BookmarkCheck size={16} className="text-[var(--g700)]" /> Remove from saved posts</> : <><Bookmark size={16} /> Save post</>}
                </button>
                {onTogglePin && (
                  <button type="button" role="menuitem" onClick={() => { onTogglePin(post.id); setMenuOpen(false); }}>
                    <Pin size={16} /> {isPinned ? 'Unpin' : 'Pin to profile'}
                  </button>
                )}
                <button type="button" role="menuitem" onClick={copyFromMenu}>
                  <Link2 size={16} /> {copiedMenu ? 'Link copied!' : 'Copy link'}
                </button>
                <button type="button" role="menuitem" onClick={() => giveFeedback('interested')}>
                  <ThumbsUp size={16} /> Interested: show more like this
                </button>
                <button type="button" role="menuitem" onClick={() => giveFeedback('not_interested')}>
                  <ThumbsDown size={16} /> Not interested: show less like this
                </button>
                {onHidePost && (
                  <button type="button" role="menuitem" onClick={hidePost}>
                    <EyeOff size={16} /> Do not show this post
                  </button>
                )}
                {!isOwner && !post.isAnonymous && post.username && (
                  <button type="button" role="menuitem" onClick={muteAuthor}>
                    <VolumeX size={16} /> Mute @{post.username}
                  </button>
                )}
                {isOwner && !String(post.id).startsWith('seed-') && (
                  <button type="button" role="menuitem" className="text-[var(--cmyk-m)]!" onClick={handleDeletePost}>
                    <Trash2 size={16} /> Delete post
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {post.text && <p className="post-text mt-2.5 mb-1.5 whitespace-pre-wrap">{post.text}</p>}
        {mediaItems.length === 1 && mediaItems[0].type === 'image' && (
          <MediaImage
            src={mediaItems[0].src}
            alt="Post image"
            width={mediaItems[0].w || undefined}
            height={mediaItems[0].h || undefined}
            priority={isPriorityMedia}
            quality={65}
            compact
            className="post-media-single"
            onClick={() => setLightboxIdx(0)}
          />
        )}
        {mediaItems.length === 1 && mediaItems[0].type === 'video' && (
          <span className="post-media-single post-media-cell" onClick={() => setLightboxIdx(0)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLightboxIdx(0); } }} aria-label="Play video">
            <video src={mediaItems[0].src} poster={mediaItems[0].poster || undefined} preload="metadata" playsInline muted />
            <span className="post-media-play" aria-hidden="true">▶</span>
            {mediaItems[0].duration ? <span className="post-media-duration">{mediaItems[0].duration}</span> : null}
          </span>
        )}
        {mediaItems.length > 1 && (
          <div className={`post-media-grid post-media-grid-${Math.min(mediaItems.length, 4)}`} role="group" aria-label={`${mediaItems.length} media items`}>
            {mediaItems.slice(0, 4).map((item, idx) => (
              <span key={idx} className="post-media-cell" onClick={() => setLightboxIdx(idx)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setLightboxIdx(idx); } }} aria-label={item.type === 'video' ? 'Play video' : `View photo ${idx + 1}`}>
                {item.type === 'video' ? (
                  <>
                    {item.src ? (
                      <video src={item.src} poster={item.poster || undefined} preload="metadata" playsInline muted />
                    ) : item.poster ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.poster} alt="Reel poster" loading="lazy" />
                    ) : null}
                    <span className="post-media-play" aria-hidden="true">▶</span>
                    {item.duration ? <span className="post-media-duration">{item.duration}</span> : null}
                  </>
                ) : (
                  <MediaImage src={item.src} alt={`Post photo ${idx + 1}`} width={item.w || undefined} height={item.h || undefined} fill priority={isPriorityMedia && idx === 0} quality={65} sizes="(max-width: 680px) calc(50vw - 22px), 302px" />
                )}
                {idx === 3 && mediaItems.length > 4 && <span className="post-media-more">+{mediaItems.length - 4}</span>}
              </span>
            ))}
          </div>
        )}

        {/* Embedded Shared Post (Facebook-style quote card) */}
        {sharedPost && (
          <Link href={`/post/${sharedPost.id}`} className="shared-embed block mt-3 mb-2 transition hover:border-[var(--g600)]">
            <div className="flex items-center gap-2">
              <Avatar name={sharedPost.authorName} src={sharedPost.avatar} size={32} ring={false} />
              <div className="min-w-0">
                <b className="block truncate text-[14px] text-[var(--ink)]">{sharedPost.authorName}</b>
                <small className="block truncate text-[12px] text-[var(--ink3)]">@{sharedPost.username}{sharedPost.createdAt ? ` · ${timeAgo(sharedPost.createdAt)}` : ''}</small>
              </div>
            </div>
            {sharedPost.text && <p className="shared-text mt-2.5 whitespace-pre-wrap text-[var(--ink2)]">{sharedPost.text}</p>}
            {sharedPost.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={sharedPost.image} loading="lazy" alt="Shared post image" className="mt-2.5 max-h-[380px] w-full rounded-xl object-contain bg-[#f2f5f3]" />
            )}
          </Link>
        )}

        {sharedToast && (
          <p className="form-ok mt-2 py-1.5! text-[13px]! flex items-center gap-1.5" role="status">
            <Repeat2 size={14} /> {sharedToast}
          </p>
        )}

        {/* Counts bar: English numerals (1, 2, ...) + clickable ReactionSummary */}
        <div className="flex items-center justify-between border-b border-[#ccd2cc] px-0.5 py-1.5">
          <ReactionSummary
            reactions={reactions}
            formatCount={fmt}
            onClick={() => setReactionsModalOpen(true)}
          />
          <div className="flex items-center gap-3">
            <button type="button" className="meta-link" onClick={() => setShowComments((v) => !v)}>
              {fmt(shownCommentCount)} comments
            </button>
            {shares > 0 && (
              <button type="button" className="meta-link" onClick={() => setShareModalOpen(true)}>
                {fmt(shares)} shares
              </button>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex gap-[5px] pt-1">
          <div
            className="reaction-wrap"
            onMouseEnter={scheduleOpen}
            onMouseLeave={scheduleClose}
            onFocus={openPicker}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPickerOpen(false); }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <button
              type="button"
              className={`action-btn ${myReaction ? 'is-reacted' : ''}`}
              style={myReaction ? { color: REACTIONS.find((r) => r.type === myReaction)?.color, backgroundColor: `${REACTIONS.find((r) => r.type === myReaction)?.color}1f` } : undefined}
              onClick={handleLikeClick}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse') return;
                clearTimeout(pressTimer.current);
                pressTimer.current = setTimeout(() => { suppressClick.current = true; setPickerOpen(true); }, 450);
              }}
              onPointerUp={() => clearTimeout(pressTimer.current)}
              onPointerCancel={() => clearTimeout(pressTimer.current)}
              onPointerLeave={() => clearTimeout(pressTimer.current)}
              aria-pressed={!!myReaction}
              aria-haspopup="menu"
              aria-expanded={pickerOpen}
            >
              {myReaction ? (
                <span key={myReaction} className="reaction-chosen">
                  <ReactionIcon type={myReaction} size={21} />
                </span>
              ) : (
                <ThumbsUp size={20} strokeWidth={2.2} className="shrink-0" aria-hidden="true" />
              )}
              {myReaction ? reactionLabel(myReaction) : 'Like'}
            </button>
            {burst && <span className="reaction-burst" aria-hidden="true"><ReactionIcon type={burst} size={34} /></span>}
            <div className={`reaction-pop ${pickerOpen ? 'is-open' : ''}`} role="menu" aria-label="Choose a reaction" aria-hidden={!pickerOpen}>
              {REACTIONS.map((r, i) => (
                <button
                  key={r.type}
                  type="button"
                  className="reaction-pick"
                  style={{ '--i': i }}
                  aria-label={r.label}
                  tabIndex={pickerOpen ? 0 : -1}
                  onClick={() => handlePick(r.type)}
                >
                  <span className="reaction-tip">{r.label}</span>
                  <span className="reaction-pick-inner"><ReactionIcon type={r.type} size={42} /></span>
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="action-btn" onClick={toggleComments} aria-expanded={showComments}>
            <MessageCircle size={18} strokeWidth={2.2} /> Comment
            {shownCommentCount > 0 && <span className="font-semibold text-[var(--ink3)]">{fmt(shownCommentCount)}</span>}
          </button>

          <button type="button" className="action-btn" onClick={() => setShareModalOpen(true)}>
            <Share2 size={18} strokeWidth={2.2} /> Share
            {shares > 0 && <span className="font-semibold text-[var(--ink3)]">{fmt(shares)}</span>}
          </button>
        </div>

        {/* Comments Section */}
        {showComments && (
          <div className="comments-box">
            {loadingComments && comments.length === 0 && (
              <p className="flex items-center gap-2 py-2 text-[13px] font-semibold text-[var(--ink3)]">
                <Loader2 size={14} className="animate-spin" /> Loading comments...
              </p>
            )}
            {!loadingComments && comments.length === 0 && (
              <p className="text-[13.5px] text-[var(--ink3)]">No comments yet. Be the first to comment!</p>
            )}
            {comments.length > 0 && (
              <ul className="grid gap-2.5">
                {comments.map((c, i) => {
                  const likeCount = Object.values(c.likes || {}).filter(Boolean).length;
                  const iLiked = Boolean(session && c.likes?.[isAnonymousSession(session) ? (session.anonymousId || 'anonymous') : myKey]);
                  const canDelete = Boolean(
                    session && (
                      (c.ownerId && c.ownerId === session.id) ||
                      (!c.isAnonymous && c.username && c.username.toLowerCase() === session.username?.toLowerCase()) ||
                      isOwner
                    ),
                  );
                  return (
                    <li key={c.id || c._tempId || i} className="comment-row">
                      <Avatar name={c.authorName} src={c.avatar} size={32} />
                      <div className="min-w-0 flex-1">
                        <div className="comment-bubble">
                          <div className="flex items-center justify-between gap-2">
                            {c.isAnonymous || c.username === 'anonymous' ? (
                              <span className="comment-author text-[var(--g900)]">{c.authorName}</span>
                            ) : (
                              <Link href={`/profile/${c.username}`} className="comment-author text-[var(--g900)] hover:underline">
                                {c.authorName}
                              </Link>
                            )}
                            {c._pending && <Loader2 size={12} className="animate-spin text-[var(--ink3)]" />}
                          </div>
                          {c.replyToName && (
                            <span className="text-[11.5px] font-bold text-[var(--g700)]">Reply to @{c.replyToName}</span>
                          )}
                          <p className="comment-text whitespace-pre-wrap break-words">{c.text}</p>
                        </div>
                        <div className="mt-1 flex items-center gap-3 px-2 text-[11.5px] font-bold text-[var(--ink3)]">
                          <span>{c.createdAt ? timeAgo(c.createdAt) : ''}</span>
                          <button
                            type="button"
                            className={`hover:underline ${iLiked ? 'text-[#1877f2]' : ''}`}
                            onClick={() => toggleCommentLike(c)}
                            disabled={!c.id}
                          >
                            <ThumbsUp size={11} className="mr-0.5 inline" /> Like{likeCount > 0 ? ` ${fmt(likeCount)}` : ''}
                          </button>
                          <button
                            type="button"
                            className="hover:underline"
                            onClick={() => { setReplyTo(c); inputRef.current?.focus(); }}
                          >
                            Reply
                          </button>
                          {canDelete && c.id && (
                            <button
                              type="button"
                              className="text-[var(--cmyk-m)] hover:underline"
                              onClick={() => removeComment(c)}
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {commentError && <p className="form-error mt-2.5 py-1.5! text-[13px]!" role="alert">{commentError}</p>}
            {commentNotice && <p className="form-ok mt-2.5 py-1.5! text-[12.5px]!" role="status">{commentNotice}</p>}

            {replyTo && (
              <div className="mt-2.5 flex items-center justify-between rounded-lg bg-[var(--g100)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--g800)]">
                <span>Replying to <b>{replyTo.authorName}</b></span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={14} /></button>
              </div>
            )}

            <form onSubmit={submitComment} className="comment-form">
              <Avatar name={session?.name || ''} src={session?.avatar} size={34} />
              <input
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submitComment(e);
                  }
                }}
                placeholder={replyTo ? `Reply to ${replyTo.authorName}...` : 'Write a comment...'}
                aria-label="Write a comment"
                maxLength={500}
              />
              <button
                type="submit"
                className="send-btn"
                disabled={!draft.trim() || sending}
                aria-label="Send comment"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={17} />}
              </button>
            </form>
          </div>
        )}
      </article>

      {lightboxIdx !== null && mediaItems[lightboxIdx] && (
        <div className="media-lightbox" role="dialog" aria-modal="true" aria-label="Media viewer" onClick={() => { setLightboxIdx(null); setZoom(1); }}>
          <button type="button" className="media-lightbox-close" onClick={() => { setLightboxIdx(null); setZoom(1); }} aria-label="Close"><X size={22} /></button>
          {mediaItems.length > 1 && (
            <>
              <button type="button" className="media-lightbox-nav media-lightbox-prev" onClick={(e) => { e.stopPropagation(); setLightboxIdx((lightboxIdx - 1 + mediaItems.length) % mediaItems.length); setZoom(1); }} aria-label="Previous media"><ChevronLeft size={26} /></button>
              <button type="button" className="media-lightbox-nav media-lightbox-next" onClick={(e) => { e.stopPropagation(); setLightboxIdx((lightboxIdx + 1) % mediaItems.length); setZoom(1); }} aria-label="Next media"><ChevronRight size={26} /></button>
            </>
          )}
          <span className="media-lightbox-count" onClick={(e) => e.stopPropagation()}>{lightboxIdx + 1} / {mediaItems.length}</span>
          {mediaItems[lightboxIdx].type === 'video' ? (
            <video src={mediaItems[lightboxIdx].src} poster={mediaItems[lightboxIdx].poster || undefined} controls autoPlay className="media-lightbox-img" onClick={(e) => e.stopPropagation()} />
          ) : (
            <div
              className="media-lightbox-zoom"
              style={{ transform: `scale(${zoom})` }}
              onWheel={(e) => { e.stopPropagation(); setZoom((z) => Math.min(4, Math.max(1, z - Math.sign(e.deltaY) * 0.25))); }}
              onDoubleClick={(e) => { e.stopPropagation(); setZoom((z) => (z > 1 ? 1 : 2)); }}
              onTouchStart={(e) => { if (e.touches.length === 2) pinchRef.current = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }}
              onTouchMove={(e) => {
                e.stopPropagation();
                if (e.touches.length === 2 && pinchRef.current) {
                  const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
                  setZoom((z) => Math.min(4, Math.max(1, z * (d / pinchRef.current))));
                  pinchRef.current = d;
                }
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={lightboxIdx} src={mediaItems[lightboxIdx].src} alt="Full post media" className="media-lightbox-img" draggable={false} onClick={(e) => e.stopPropagation()} />
            </div>
          )}
        </div>
      )}

      <ReactionsModal
        open={reactionsModalOpen}
        onClose={() => setReactionsModalOpen(false)}
        reactions={reactions}
        formatCount={fmt}
      />

      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        post={post}
        onTimelineShared={handleTimelineShared}
        onLinkCopied={handleLinkCopied}
      />
    </Reveal>
  );
}
