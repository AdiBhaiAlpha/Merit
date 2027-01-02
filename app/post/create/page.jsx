'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronRight, EyeOff, Globe, ImagePlus, Loader2, Lock, MapPin, Send, Smile, Users, X,
} from 'lucide-react';
import Avatar from '@/components/Avatar';
import { createPost, pushNotification, saveLocalPost } from '@/lib/db';
import { enqueueAction } from '@/lib/offline/queue';
import { ANONYMOUS_NAME, isAnonymousSession, uploadImage, useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';

const AUDIENCES = [
  { id: 'public', label: 'Public', icon: Globe },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'only_me', label: 'Only me', icon: Lock },
];
const MOODS = ['Happy', 'Excited', 'Grateful', 'Thinking', 'Tired'];

export default function CreatePostPage() {
  const router = useRouter();
  const session = useSession();
  const prefs = usePrefs();
  const [text, setText] = useState('');
  const [audience, setAudience] = useState(prefs.defaultAudience || 'public');
  const [mood, setMood] = useState('');
  const [files, setFiles] = useState([]); // [{ file, url }]
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const textRef = useRef(null);

  useEffect(() => { setAudience(prefs.defaultAudience || 'public'); }, [prefs.defaultAudience]);
  useEffect(() => {
    if (session) textRef.current?.focus();
    else router.replace('/login?next=%2Fpost%2Fcreate');
  }, [session, router]);

  useEffect(() => () => files.forEach(({ url }) => URL.revokeObjectURL(url)), [files]);

  const addFiles = (picked) => {
    const list = [...picked].filter((f) => f.type.startsWith('image/'));
    if (!list.length) { setError('Only image files are allowed.'); return; }
    setError('');
    const entries = list.map((f) => {
      const entry = { file: f, url: URL.createObjectURL(f), w: 0, h: 0, ready: null };
      // Probe dimensions now, but expose a promise: submit awaits it, so the
      // stored imagesMeta reliably carries the real aspect ratio (previously
      // a fast submit raced the async onload and stored 0x0, causing feed CLS).
      entry.ready = new Promise((resolve) => {
        const probe = new Image();
        const timer = setTimeout(resolve, 3000);
        probe.onload = () => { clearTimeout(timer); entry.w = probe.naturalWidth || 0; entry.h = probe.naturalHeight || 0; resolve(); };
        probe.onerror = () => { clearTimeout(timer); resolve(); };
        probe.src = entry.url;
      });
      return entry;
    });
    setFiles((prev) => [...prev, ...entries].slice(0, 10));
  };
  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    if (inputRef.current) inputRef.current.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    if ((!text.trim() && !files.length) || busy || !session) return;
    setBusy(true); setError('');
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (files.length) { setError('Photos need an internet connection to upload. Remove them or reconnect to post.'); setBusy(false); return; }
      const anonQ = isAnonymousSession(session);
      const queuedPost = {
        authorId: anonQ ? 'anonymous' : (session.id || 'guest'),
        authorName: anonQ ? ANONYMOUS_NAME : session.name,
        username: anonQ ? 'anonymous' : session.username,
        avatar: anonQ ? '' : (session.avatar || ''),
        isAnonymous: anonQ, ownerId: session.id || '',
        audience, text: text.trim(), image: '', images: [], imagesMeta: [],
        createdAt: Date.now(), reactions: {}, commentsCount: 0, shares: 0,
      };
      await enqueueAction({ type: 'createPost', userId: session.id || session.username, payload: { post: queuedPost } }).catch(() => {});
      setBusy(false);
      router.push('/');
      return;
    }
    try {
      const images = [];
      const imagesMeta = [];
      await Promise.all(files.map((e) => e.ready).filter(Boolean));
      for (const { file, w, h } of files) {
        images.push(await uploadImage(file));
        let tw = w || 0, th = h || 0;
        if (w && h) {
          const displayRatio = Math.max(4 / 5, w / h);
          tw = Math.round(Math.min(w, h * displayRatio));
          th = Math.round(Math.min(h, tw / displayRatio));
        }
        imagesMeta.push({ w: w || 0, h: h || 0, tw, th });
      }
      const anon = isAnonymousSession(session);
      const post = {
        authorId: anon ? 'anonymous' : (session.id || 'guest'),
        authorName: anon ? ANONYMOUS_NAME : session.name,
        username: anon ? 'anonymous' : session.username,
        avatar: anon ? '' : (session.avatar || ''),
        isAnonymous: anon, ownerId: session.id || '',
        audience, text: text.trim(), image: images[0] || '', images, imagesMeta,
        createdAt: Date.now(), reactions: {}, commentsCount: 0, shares: 0,
      };
      const saved = await createPost(post).catch(() => saveLocalPost({ id: `local-${Date.now()}`, ...post }));
      pushNotification('broadcast', { type: 'post', postId: saved.id, fromName: session.name, fromUsername: session.username, createdAt: Date.now(), read: false });
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(err.message || 'Could not post. Please try again.');
      setBusy(false);
    }
  };

  if (!session) return <div className="create-post-page"><div className="skeleton" style={{ minHeight: 360 }} /></div>;

  const anon = isAnonymousSession(session);
  const curAud = AUDIENCES.find((a) => a.id === audience) || AUDIENCES[0];

  return (
    <div className="create-post-page">
      <form className="create-post-main" onSubmit={submit}>
        <div className="create-post-head">
          <Avatar name={session.name} src={session.avatar} size={40} ring={false} />
          <h1>Create post</h1>
          <button type="submit" className="primary-btn ml-auto !px-4 !py-2 !min-h-[36px]" disabled={(!text.trim() && !files.length) || busy}>
            {busy ? 'Posting…' : 'Post'}
          </button>
          <Link href="/" className="create-post-close" aria-label="Close"><X size={20} /></Link>
        </div>

        <div className="create-post-body">
          <div className="create-post-chips">
            <button type="button" className="create-post-chip" onClick={() => setMood(MOODS[(MOODS.indexOf(mood) + 1) % MOODS.length] || MOODS[0])}>
              <Smile size={18} /> {mood ? `Feeling ${mood}` : 'Feeling/activity'}
            </button>
            <span className="create-post-chip" aria-hidden="true"><MapPin size={18} /> Location</span>
            <span className="create-post-chip" aria-hidden="true"><Users size={18} /> Tag/collaborate</span>
          </div>

          {anon && <p className="anon-note mb-3" role="status"><EyeOff size={15} /> Anonymous mode is on — your name and photo won't appear on this post.</p>}

          <textarea
            ref={textRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 360)}px`;
            }}
            placeholder="What's on your mind?"
            aria-label="What's on your mind?"
            maxLength={1000}
            className="cp-textarea"
          />

          {mood && <button type="button" className="audience-pill mt-1" onClick={() => setMood('')}>{mood} ×</button>}

          <div
            className={`cp-dropzone ${drag ? 'is-drag' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files); }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click(); }}
          >
            <span><ImagePlus size={30} /></span>
            <b>Add photos or videos</b>
            <small>or drag and drop</small>
            <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} aria-label="Choose photos" />
          </div>

          {files.length > 0 && (
            <div className="cp-previews">
              {files.map(({ url }, idx) => (
                <div key={idx} className="cp-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="Upload preview" />
                  <button type="button" onClick={() => removeFile(idx)} aria-label="Remove image"><X size={15} /></button>
                </div>
              ))}
            </div>
          )}

          {error && <p className="composer-error" role="alert">{error}</p>}

          <p className="cp-section-title">Share</p>
          <div className="flex items-center gap-10 px-2 py-1">
            <Avatar name={session.name} src={session.avatar} size={34} ring={false} />
            <div className="min-w-0 flex-1">
              <b className="block text-[15px] cp-dark-text">{session.name}</b>
              <button type="button" onClick={() => setAudience(AUDIENCES[(AUDIENCES.findIndex((a) => a.id === audience) + 1) % AUDIENCES.length].id)} className="flex items-center gap-1 text-[13px] cp-muted-text hover:underline">
                <curAud.icon size={13} /> {curAud.label}
              </button>
            </div>
            <ChevronRight size={18} className="cp-muted-text" />
          </div>

          <div className="mt-2">
            {AUDIENCES.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => setAudience(id)} className="cp-row" aria-pressed={audience === id}>
                <Icon size={18} />
                <span><b className="block text-[15px]">{label}</b><small>{id === 'public' ? 'Everyone' : id === 'friends' ? 'Your friends' : 'Only you'}</small></span>
                <span className={`ml-auto h-4 w-4 rounded-full border-2 ${audience === id ? 'border-[#0866ff] bg-[#0866ff] shadow-[inset_0_0_0_3px_#fff]' : 'border-[#ccd0d5]'}`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="cp-footer">
          <button type="submit" className="cp-post-btn" disabled={(!text.trim() && !files.length) || busy}>
            {busy ? <><Loader2 size={17} className="animate-spin inline mr-1" /> Posting...</> : <><Send size={16} className="inline mr-1" /> Post</>}
          </button>
        </div>
      </form>

      <div className="cp-preview-col">
        <p className="cp-preview-title">Preview</p>
        <div className="cp-preview-card">
          <div className="flex items-center gap-2.5">
            <Avatar name={session.name} src={session.avatar} size={40} ring={false} />
            <div>
              <b className="block text-[15px] cp-dark-text">{anon ? ANONYMOUS_NAME : session.name}</b>
              <small className="cp-muted-text">Just now · <curAud.icon size={11} className="inline" /></small>
            </div>
          </div>
          {text.trim() && <p className="cp-preview-text">{text.trim()}</p>}
          {files.length > 0 && (
            <div className="cp-preview-imgs">
              {files.map(({ url }, idx) => <img key={idx} src={url} alt="Preview" />)}
            </div>
          )}
          <div className="cp-preview-actions"><span>👍 Like</span><span>💬 Comment</span><span>↗ Share</span></div>
        </div>
      </div>
    </div>
  );
}
