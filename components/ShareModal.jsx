'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Globe, Link2, Loader2, Lock, MessageSquare, Repeat2, Share2, Users, X } from 'lucide-react';
import Avatar from './Avatar';
import { createPost, saveLocalPost } from '@/lib/db';
import { ANONYMOUS_NAME, isAnonymousSession, timeAgo, useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';

const AUDIENCES = [
  { id: 'public', label: 'Public', icon: Globe },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'only_me', label: 'Only me', icon: Lock },
];

export default function ShareModal({ open, onClose, post, onTimelineShared, onLinkCopied }) {
  const session = useSession();
  const router = useRouter();
  const prefs = usePrefs();
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState(prefs.defaultAudience || 'public');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  // Share the original post if someone shares an already-shared post (Facebook behavior).
  const target = post?.sharedPost || post;

  useEffect(() => {
    if (!open) return;
    setCaption('');
    setAudience(prefs.defaultAudience || 'public');
    setError('');
    setCopied(false);
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose, prefs.defaultAudience]);

  if (!open || !target) return null;

  const postUrl = typeof window !== 'undefined' ? `${window.location.origin}/post/${target.id}` : `/post/${target.id}`;
  const anon = isAnonymousSession(session);

  const shareToTimeline = async (e) => {
    e.preventDefault();
    if (!session) {
      onClose?.();
      router.push(`/login?next=${encodeURIComponent(window.location.pathname || '/')}`);
      return;
    }
    setBusy(true);
    setError('');
    const sharedSnapshot = {
      id: target.id,
      authorId: target.authorId || '',
      authorName: target.authorName || 'User',
      username: target.username || '',
      avatar: target.avatar || '',
      isAnonymous: !!target.isAnonymous,
      text: target.text || '',
      image: target.image || '',
      createdAt: target.createdAt || Date.now(),
    };
    const newPost = {
      authorId: anon ? 'anonymous' : (session.id || 'guest'),
      authorName: anon ? ANONYMOUS_NAME : session.name,
      username: anon ? 'anonymous' : session.username,
      avatar: anon ? '' : (session.avatar || ''),
      isAnonymous: anon,
      ownerId: session.id || '',
      audience,
      text: caption.trim(),
      image: '',
      sharedPost: sharedSnapshot,
      createdAt: Date.now(),
      reactions: {},
      commentsCount: 0,
      shares: 0,
    };
    try {
      let saved;
      try {
        saved = await createPost(newPost);
      } catch {
        // Offline / RTDB blocked fallback so the share still persists locally
        saved = saveLocalPost({ id: `local-${Date.now()}`, ...newPost });
      }
      onTimelineShared?.(saved);
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Could not share. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(postUrl);
      setCopied(true);
      onLinkCopied?.();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the link.');
    }
  };

  const nativeShare = async () => {
    if (!navigator.share) { copyLink(); return; }
    try {
      await navigator.share({ title: `${target.authorName} · Merit.`, text: target.text?.slice(0, 120) || '', url: postUrl });
      onLinkCopied?.();
      onClose?.();
    } catch {}
  };

  const sendInMessage = () => {
    onClose?.();
    router.push(`/messages`);
    try { navigator.clipboard.writeText(`Check out this post: ${postUrl}`); } catch {}
  };

  return (
    <div className="content-overlay" role="dialog" aria-modal="true" aria-label="Share this post" onClick={onClose}>
      <div className="share-modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h3 className="flex items-center gap-2 text-[17px] font-extrabold text-[var(--g900)]">
            <Repeat2 size={19} className="text-[var(--g700)]" /> Share
          </h3>
          <button type="button" className="content-close static!" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={shareToTimeline} className="p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <Avatar name={anon ? ANONYMOUS_NAME : (session?.name || 'User')} src={anon ? '' : session?.avatar} size={40} />
            <div className="min-w-0">
              <b className="block truncate text-[14.5px] text-[var(--ink)]">
                {session ? (anon ? ANONYMOUS_NAME : session.name)  : 'Share to your timeline'}
              </b>
              <div className="mt-1 flex flex-wrap gap-1" role="radiogroup" aria-label="Who can see this">
                {AUDIENCES.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={audience === id}
                    onClick={() => setAudience(id)}
                    className={`audience-pill ${audience === id ? 'is-active' : ''}`}
                  >
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Write something about this post (optional)..."
            className="composer-input w-full !min-h-[68px]"
            aria-label="Share caption"
          />

          {/* Embedded preview of the post being shared */}
          <div className="shared-embed mt-3">
            <div className="flex items-center gap-2">
              <Avatar name={target.authorName} src={target.avatar} size={30} ring={false} />
              <div className="min-w-0">
                <b className="block truncate text-[13.5px] text-[var(--ink)]">{target.authorName}</b>
                <small className="block truncate text-[11.5px] text-[var(--ink3)]">@{target.username} · {target.createdAt ? timeAgo(target.createdAt) : ''}</small>
              </div>
            </div>
            {target.text && <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-[13.5px] leading-[1.55] text-[var(--ink2)]">{target.text}</p>}
            {target.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={target.image} alt="" className="mt-2 max-h-40 w-full rounded-lg object-cover" />
            )}
          </div>

          {error && <p className="form-error mt-3" role="alert">{error}</p>}

          <button type="submit" className="primary-btn mt-3 w-full" disabled={busy}>
            {busy ? <><Loader2 size={16} className="animate-spin" /> Sharing...</> : <><Repeat2 size={16} /> Share to my timeline now</>}
          </button>
        </form>

        <div className="grid grid-cols-3 gap-2 border-t border-[var(--line)] px-4 py-3">
          <button type="button" className="share-quick-btn" onClick={copyLink}>
            {copied ? <Check size={17} className="text-[var(--g700)]" /> : <Link2 size={17} />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
          <button type="button" className="share-quick-btn" onClick={sendInMessage}>
            <MessageSquare size={17} />
            <span>Send in a message</span>
          </button>
          <button type="button" className="share-quick-btn" onClick={nativeShare}>
            <Share2 size={17} />
            <span>Other apps</span>
          </button>
        </div>
      </div>
    </div>
  );
}
