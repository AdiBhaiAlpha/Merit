'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeft, Check, CheckCheck, ChevronDown, Clapperboard, Copy, FileText, Flag, ImagePlus, Loader2, MapPin,
  Mic, MoreHorizontal, Pencil, Plus, Reply, Send, Share2, Smile, Trash2, Video, X,
} from 'lucide-react';
import Avatar from './Avatar';
import { bnNum } from './icons';
import {
  conversationId, createReport, deleteMessage, getConversation, getConversations, getListings, getMessages,
  getReels, getPosts, getTyping, getUsers, patchConversation, patchMessage, sendMessage, setTyping,
} from '@/lib/db';
import { getCachedMessages, putCachedMessages } from '@/lib/offline/db';
import { enqueueAction } from '@/lib/offline/queue';
import { isAnonymousSession, isOnline, notifyUnreadChanged, timeAgo, uploadImage, usePresence, useSession } from '@/lib/client';
import { toggleMuteAuthor, usePrefs } from '@/lib/preferences';
import { captureThumbnail } from '@/lib/reelsClient';
import { formatFileSize, getChatMediaUrl, uploadChatMedia } from '@/lib/chatMedia';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// Stable component type (module level): React keeps the same DOM node across
// polls, so the indicator only animates once and then updates in place.
function SeenIndicator({ status, at, otherName, otherAvatar }) {
  if (!status) return null;
  const label = status === 'seen' ? 'Seen' : status === 'delivered' ? 'Delivered' : 'Sent';
  return (
    <div className="seen-row" aria-label={`Status: ${label}`} title={`${label}${at ? ` · ${new Date(at).toLocaleString('en-US')}` : ''}`}>
      {status === 'seen' ? (
        <>
          <span className="relative inline-block"><Avatar name={otherName} src={otherAvatar} size={16} ring={false} /><span className="seen-check"><CheckCheck size={11} strokeWidth={3} /></span></span>
          <span className="seen-word">Seen · {timeAgo(at)}</span>
        </>
      ) : status === 'delivered' ? (
        <><CheckCheck size={14} className="text-[#9aa5ad]" /><span>Delivered · {timeAgo(at)}</span></>
      ) : (
        <><Check size={14} className="text-[#9aa5ad]" /><span>Sent · {timeAgo(at)}</span></>
      )}
    </div>
  );
}

const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const REPORT_REASONS = ['Spam', 'Harassment', 'Inappropriate content', 'Scam', 'Other'];

function messagePreview(message) {
  if (!message) return '';
  if (message.type === 'image') return '📷 Photo';
  if (message.type === 'video') return '🎬 Video';
  if (message.type === 'audio') return '🎵 Voice message';
  if (message.type === 'file') return `📄 ${message.file?.name || 'File'}`;
  if (message.type === 'location') return '📍 Location';
  if (message.type === 'share') return `Shared ${message.share?.kind || 'content'}`;
  return message.text || '';
}

function ChatMediaPlayer({ message }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const objectKey = message.video?.objectKey || message.audio?.objectKey || message.file?.objectKey;
  useEffect(() => {
    let alive = true;
    if (!objectKey) { setFailed(true); return undefined; }
    getChatMediaUrl(objectKey).then((u) => { if (alive) setUrl(u); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [objectKey]);
  if (failed) return <span className="chat-media-failed">Media unavailable — sign in with email or Google to view it.</span>;
  if (!url) return <span className="chat-media-loading"><Loader2 size={16} className="animate-spin" /> Loading media…</span>;
  if (message.type === 'video') return <video src={url} poster={message.video?.thumbnailUrl || undefined} controls playsInline preload="metadata" className="chat-video" />;
  if (message.type === 'audio') return <audio src={url} controls preload="metadata" className="chat-audio" aria-label="Voice message" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="chat-file-link" download={message.file?.name}>
      <FileText size={18} /><span>{message.file?.name || 'File'}<small>{formatFileSize(message.file?.size)}</small></span>
    </a>
  );
}

function MessageBody({ message }) {
  const share = message.share;
  if (message.type === 'image' && message.image) {
    return (
      <a href={message.image} target="_blank" rel="noreferrer" className="chat-image-link">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={message.image} alt="Shared photo" loading="lazy" />
      </a>
    );
  }
  if (message.type === 'video' || message.type === 'audio' || message.type === 'file') return <ChatMediaPlayer message={message} />;
  if (message.type === 'location' && message.location) {
    const { lat, lng } = message.location;
    return (
      <a className="chat-share-card" href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noreferrer">
        <span className="chat-share-ico"><MapPin size={18} /></span>
        <span><b>Shared location</b><small>Tap to open in maps · {Number(lat).toFixed(4)}, {Number(lng).toFixed(4)}</small></span>
      </a>
    );
  }
  if (message.type === 'share' && share) {
    const href = share.kind === 'post' ? `/post/${share.refId}` : share.kind === 'profile' ? `/profile/${share.refId}` : share.kind === 'listing' ? `/marketplace/${share.refId}` : share.kind === 'reel' ? '/reels' : share.url || '#';
    return (
      <Link href={href} className="chat-share-card">
        {share.image ? <span className="chat-share-thumb">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={share.image} alt="" loading="lazy" /></span> : <span className="chat-share-ico"><Share2 size={18} /></span>}
        <span><b>{share.title || 'Shared content'}</b><small>{share.subtitle || share.kind}</small></span>
      </Link>
    );
  }
  return <>{message.text}</>;
}

export default function ChatPane({ otherUsername, showBack = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const session = useSession();
  const me = session?.username || '';
  const convId = conversationId(me, otherUsername);

  const [other, setOther] = useState(null);
  const [msgs, setMsgs] = useState(null);
  const [theirMeta, setTheirMeta] = useState(null);
  const [typingOther, setTypingOther] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const presence = usePresence(otherUsername);
  const onlineNow = isOnline(presence);
  const prefs = usePrefs();
  const isBlocked = Boolean(otherUsername && (prefs.mutedAuthors || []).some((name) => name.toLowerCase() === String(otherUsername).toLowerCase()));
  const [menuForId, setMenuForId] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [tray, setTray] = useState([]);
  const [mediaBusy, setMediaBusy] = useState('');
  const [mediaProgress, setMediaProgress] = useState(0);
  const [actionError, setActionError] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [forwardFor, setForwardFor] = useState(null);
  const [forwardConvs, setForwardConvs] = useState([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTab, setShareTab] = useState('posts');
  const [shareQuery, setShareQuery] = useState('');
  const [shareData, setShareData] = useState({ posts: [], reels: [], users: [], listings: [] });
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const recorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recTimerRef = useRef(null);
  const photoInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const [hiddenIds, setHiddenIds] = useState(() => new Set());
  useEffect(() => {
    try { setHiddenIds(new Set(JSON.parse(sessionStorage.getItem(`merit-hidden-msgs:${convId}`) || '[]'))); }
    catch { setHiddenIds(new Set()); }
  }, [convId]);
  const hideMessageLocally = (id) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      try { sessionStorage.setItem(`merit-hidden-msgs:${convId}`, JSON.stringify([...next])); } catch {}
      return next;
    });
  };

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const paneRef = useRef(null);
  const lastTypeRef = useRef(0);
  const marksRef = useRef({ delivered: 0, read: 0 });
  const sigRef = useRef('');
  const atBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);
  const olderAnchorRef = useRef(null);
  const draftKey = `merit-chat-draft:${convId}`;
  const [visibleCount, setVisibleCount] = useState(50);
  const [pendingBelow, setPendingBelow] = useState(0);

  // Not logged in (proxy usually catches this first) -> login, then back here.
  useEffect(() => {
    if (session === null && me === '') {
      const t = setTimeout(() => {
        if (!session) router.replace(`/login?next=${encodeURIComponent(pathname || `/messages/${otherUsername}`)}`);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [session, me, router, pathname, otherUsername]);

  const loadOther = useCallback(async () => {
    const users = (await getUsers().catch(() => [])) || [];
    const found = users.find((u) => u.username?.toLowerCase() === String(otherUsername).toLowerCase());
    setOther(found || { name: otherUsername, username: otherUsername, avatar: '' });
  }, [otherUsername]);

  const markDeliveredAndSeen = useCallback(async (list, myMeta) => {
    if (!me || !list?.length) return;
    const maxTheir = Math.max(0, ...list.filter((m) => !m.mine).map((m) => m.createdAt || 0));
    if (!maxTheir) return;
    const patch = {};
    let changed = false;
    if (maxTheir > (myMeta?.lastDeliveredAt || 0) && maxTheir > marksRef.current.delivered) {
      patch.lastDeliveredAt = maxTheir; marksRef.current.delivered = maxTheir; changed = true;
    }
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (visible && maxTheir > (myMeta?.lastReadAt || 0) && maxTheir > marksRef.current.read) {
      patch.lastReadAt = maxTheir; patch.unreadCount = 0; marksRef.current.read = maxTheir; changed = true;
    }
    if (changed) {
      await patchConversation(me, convId, patch);
      notifyUnreadChanged();
    }
  }, [me, convId]);

  const loadAll = useCallback(async () => {
    if (!me) return;
    const [list, myMeta, tMeta, t] = await Promise.all([
      getMessages(convId).catch(() => []),
      getConversation(me, convId).catch(() => null),
      getConversation(otherUsername, convId).catch(() => null),
      getTyping(convId, otherUsername).catch(() => 0),
    ]);
    let effectiveList = list;
    if (list.length) {
      putCachedMessages(convId, me, list).catch(() => {});
    } else if (typeof navigator !== 'undefined' && !navigator.onLine) {
      effectiveList = await getCachedMessages(convId, me).catch(() => []);
    }
    const normalized = effectiveList.map((m) => ({ ...m, mine: m.from === me || m.ownerId === me || (!!session?.anonymousId && m.from === session.anonymousId) }));
    // Only touch state when something actually changed. Otherwise the
    // sent/seen indicator and bubbles would re-render (and blink) every poll.
    const sig = JSON.stringify([
      normalized.map((m) => [m.id, m.createdAt, m.text, m.type || 'text', m.image || '', m.editedAt || 0, m.reactions || {}, m.video?.objectKey || '', m.audio?.objectKey || '', m.file?.objectKey || '', m.share?.refId || '', m.replyTo?.id || '']),
      (tMeta?.lastReadAt || 0), (tMeta?.lastDeliveredAt || 0),
      !!t && Date.now() - t < 6000,
    ]);
    if (sig !== sigRef.current) {
      sigRef.current = sig;
      setMsgs((prev) => {
        if (!prev) return normalized;
        const serverIds = new Set(normalized.map((m) => m.id));
        const pending = prev.filter((m) => String(m.id).startsWith('temp-') && !serverIds.has(m.id));
        return [...normalized, ...pending].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      });
      setTheirMeta(tMeta);
      setTypingOther(!!t && Date.now() - t < 6000);
    }
    markDeliveredAndSeen(normalized, myMeta);
  }, [me, otherUsername, convId, markDeliveredAndSeen]);

  useEffect(() => { loadOther(); }, [loadOther]);
  useEffect(() => {
    if (!me) return;
    loadAll();
    const iv = setInterval(loadAll, 3000);
    return () => { clearInterval(iv); setTyping(convId, me, 0); };
  }, [me, loadAll, convId]);

  // Restore a saved draft for this conversation (this device only).
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`merit-chat-draft:${convId}`) || '';
      if (saved) setDraft(saved);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convId]);

  // Keyboard-aware resizing: the visual viewport shrinks when the IME opens.
  // Apply only that shrinkage as bottom inset on the fixed chat root; the
  // header stays put and the message viewport (flex:1) gets shorter.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const applyInset = () => {
      const keyboardHeight = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      paneRef.current?.style.setProperty('--chat-ime-inset', `${Math.round(keyboardHeight)}px`);
      if (atBottomRef.current && scrollRef.current) {
        requestAnimationFrame(() => {
          const el = scrollRef.current;
          if (el) el.scrollTop = el.scrollHeight;
        });
      }
    };
    applyInset();
    viewport.addEventListener('resize', applyInset);
    viewport.addEventListener('scroll', applyInset);
    return () => {
      viewport.removeEventListener('resize', applyInset);
      viewport.removeEventListener('scroll', applyInset);
      paneRef.current?.style.setProperty('--chat-ime-inset', '0px');
    };
  }, []);

  const persistDraft = (value) => {
    try {
      if (value.trim()) sessionStorage.setItem(draftKey, value);
      else sessionStorage.removeItem(draftKey);
    } catch {}
  };

  const scrollToLatest = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    atBottomRef.current = true;
    setPendingBelow(0);
  }, []);

  // Follow the latest message only when the reader is already at the bottom
  // (or sends their own message). Reading history is never yanked downward.
  useEffect(() => {
    if (!msgs) return;
    const added = Math.max(0, msgs.length - prevMsgCountRef.current);
    const lastMine = msgs.length > 0 && msgs[msgs.length - 1]?.mine;
    prevMsgCountRef.current = msgs.length;
    if (lastMine) {
      atBottomRef.current = true;
      setPendingBelow(0);
      requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; });
    } else if (atBottomRef.current) {
      requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; });
    } else if (added > 0) {
      setPendingBelow((count) => count + added);
    }
  }, [msgs, typingOther]);

  // When older messages are prepended into the visible window, keep the
  // reader anchored to the same message instead of jumping.
  useEffect(() => {
    const anchor = olderAnchorRef.current;
    const el = scrollRef.current;
    if (!anchor || !el) return;
    el.scrollTop = anchor.top + (el.scrollHeight - anchor.height);
    olderAnchorRef.current = null;
  }, [visibleCount]);

  const onListScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    atBottomRef.current = nearBottom;
    if (nearBottom) setPendingBelow(0);
  };

  const loadOlder = () => {
    const el = scrollRef.current;
    if (el) olderAnchorRef.current = { height: el.scrollHeight, top: el.scrollTop };
    setVisibleCount((count) => count + 50);
  };

  const onDraftChange = (e) => {
    const v = e.target.value;
    setDraft(v);
    persistDraft(v);
    const now = Date.now();
    if (v.trim() && now - lastTypeRef.current > 2000) {
      lastTypeRef.current = now;
      setTyping(convId, me, now);
    } else if (!v.trim()) {
      setTyping(convId, me, 0);
    }
  };

  const patchPreview = async (targetConvId, targetUsername, fields, previewText, ts, { mine: isMineSide }) => {
    if (isMineSide) {
      patchConversation(me, targetConvId, {
        withUsername: targetUsername, withName: other?.name || targetUsername, avatar: other?.avatar || '',
        lastMessage: previewText, lastFrom: me, lastAt: ts, unreadCount: 0, lastReadAt: ts,
      });
    } else {
      const existing = await getConversation(targetUsername, targetConvId).catch(() => null);
      patchConversation(targetUsername, targetConvId, {
        withUsername: me, withName: session?.name || me, avatar: session?.avatar || '',
        lastMessage: previewText, lastFrom: me, lastAt: ts, unreadCount: (existing?.unreadCount || 0) + 1,
      });
    }
  };

  // Send any message record (text/image/video/audio/file/location/share) into
  // the open conversation, updating both conversation previews.
  const sendToCurrent = async (fields, previewText) => {
    if (sending || !me || isBlocked) return false;
    setSending(true);
    setActionError('');
    const ts = Date.now();
    const anonNow = isAnonymousSession(session);
    const base = { from: anonNow ? (session.anonymousId || 'anonymous') : me, ownerId: me, isAnonymous: anonNow, createdAt: ts, status: 'sent', ...fields };
    const optimistic = { id: `temp-${ts}`, ...base, mine: true };
    setMsgs((m) => [...(m || []), optimistic]);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await enqueueAction({ type: 'message', userId: me, payload: {
          convId, me, otherUsername, otherName: other?.name || otherUsername, otherAvatar: other?.avatar || '',
          myName: session?.name || me, myAvatar: session?.avatar || '',
          message: { ...base, status: 'pending' },
        } }).catch(() => {});
        setMsgs((m) => (m || []).map((x) => (x.id === optimistic.id ? { ...x, pending: true } : x)));
        return true;
      }
      const saved = await sendMessage(convId, base);
      setMsgs((m) => (m || []).map((x) => (x.id === optimistic.id ? { ...saved, mine: true } : x)));
      await patchPreview(convId, otherUsername, base, previewText, ts, { mine: true });
      await patchPreview(convId, otherUsername, base, previewText, ts, { mine: false });
      notifyUnreadChanged();
      return true;
    } catch {
      setMsgs((m) => (m || []).filter((x) => x.id !== optimistic.id));
      setActionError('Could not send that message. Please try again.');
      return false;
    } finally { setSending(false); inputRef.current?.focus(); }
  };

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending || !me || isBlocked) return;
    const replySnapshot = replyTo ? { id: replyTo.id, from: replyTo.from, text: replyTo.text || '', type: replyTo.type || 'text' } : undefined;
    setDraft('');
    persistDraft('');
    setReplyTo(null);
    setTyping(convId, me, 0);
    const ok = await sendToCurrent({ type: 'text', text, ...(replySnapshot ? { replyTo: replySnapshot } : {}) }, text);
    if (!ok) { setDraft(text); persistDraft(text); }
  };

  const clearTray = () => {
    tray.forEach((item) => { if (item.url) URL.revokeObjectURL(item.url); });
    setTray([]);
  };

  const sendTrayMedia = async () => {
    if (!tray.length || mediaBusy) return;
    setMediaBusy('upload');
    setMediaProgress(0);
    setActionError('');
    try {
      const caption = draft.trim();
      for (let i = 0; i < tray.length; i += 1) {
        const item = tray[i];
        let fields;
        let preview;
        if (item.kind === 'image') {
          const url = await uploadImage(item.file, { operation: 'chat_photo', userId: me });
          fields = { type: 'image', image: url, text: i === 0 ? caption : '' };
          preview = caption || 'Photo';
        } else if (item.kind === 'video') {
          const meta = await probeChatVideo(item.file).catch(() => ({}));
          const thumbnailUrl = meta ? await captureThumbnail(item.file).catch(() => '') : '';
          const { objectKey } = await uploadChatMedia(item.file, { onProgress: setMediaProgress });
          fields = { type: 'video', video: { objectKey, mimeType: item.file.type, name: item.file.name, size: item.file.size, duration: meta?.duration || 0, thumbnailUrl }, text: i === 0 ? caption : '' };
          preview = caption || 'Video';
        } else {
          const { objectKey } = await uploadChatMedia(item.file, { onProgress: setMediaProgress });
          fields = { type: 'file', file: { objectKey, mimeType: item.file.type || 'application/octet-stream', name: item.file.name, size: item.file.size }, text: i === 0 ? caption : '' };
          preview = item.file.name;
        }
        if (replyTo) fields.replyTo = { id: replyTo.id, from: replyTo.from, text: replyTo.text || '', type: replyTo.type || 'text' };
        // eslint-disable-next-line no-await-in-loop
        const ok = await sendToCurrent(fields, preview);
        if (!ok) throw new Error('upload');
        if (i === 0) { setDraft(''); persistDraft(''); setReplyTo(null); }
      }
      clearTray();
      setAttachOpen(false);
    } catch {
      setActionError('Could not upload that attachment. Check your connection and try again.');
    } finally { setMediaBusy(''); setMediaProgress(0); }
  };

  const probeChatVideo = (file) => new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve({ duration: video.duration || 0 }); };
    video.onerror = () => { URL.revokeObjectURL(url); resolve({ duration: 0 }); };
    video.src = url;
  });

  const stopRecording = (sendIt) => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    recorder.onstop = async () => {
      clearInterval(recTimerRef.current);
      setRecording(false);
      if (!sendIt) { recordedChunksRef.current = []; return; }
      const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      recordedChunksRef.current = [];
      if (!blob.size) return;
      setMediaBusy('voice');
      setMediaProgress(0);
      try {
        const file = new File([blob], `voice-${Date.now()}.webm`, { type: blob.type || 'audio/webm' });
        const { objectKey } = await uploadChatMedia(file, { onProgress: setMediaProgress });
        await sendToCurrent({ type: 'audio', audio: { objectKey, mimeType: file.type, name: file.name, size: file.size, duration: recSeconds } }, 'Voice message');
      } catch {
        setActionError('Could not send that voice message. Please try again.');
      } finally { setMediaBusy(''); setMediaProgress(0); }
    };
    try { recorder.stop(); } catch {}
  };

  const startRecording = async () => {
    setActionError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size) recordedChunksRef.current.push(e.data); };
      recorder.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = setInterval(() => setRecSeconds((s) => s + 1), 1000);
      stream.getTracks().forEach((track) => recorder.addEventListener('stop', () => track.stop(), { once: true }));
    } catch {
      setActionError('Microphone access was denied or unavailable.');
    }
  };

  const shareCurrentLocation = async () => {
    if (!navigator.geolocation) { setActionError('Location is not available in this browser.'); return; }
    if (!window.confirm('Share your current location in this conversation?')) return;
    setMediaBusy('location');
    try {
      const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 }));
      await sendToCurrent({ type: 'location', location: { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy || 0 } }, 'Location');
      setAttachOpen(false);
    } catch {
      setActionError('Could not get your location. Check location permission and try again.');
    } finally { setMediaBusy(''); }
  };

  const openSharePicker = async () => {
    setShareOpen(true);
    setAttachOpen(false);
    const [postsRes, reelsRes, usersRes, listingsRes] = await Promise.allSettled([getPosts(), getReels(), getUsers(), getListings()]);
    setShareData({
      posts: postsRes.status === 'fulfilled' ? (postsRes.value || []).slice(0, 60) : [],
      reels: reelsRes.status === 'fulfilled' ? (reelsRes.value || []).slice(0, 40) : [],
      users: usersRes.status === 'fulfilled' ? (usersRes.value || []).slice(0, 80) : [],
      listings: listingsRes.status === 'fulfilled' ? (listingsRes.value || []).slice(0, 40) : [],
    });
  };

  const sendShare = async (share) => {
    setShareOpen(false);
    await sendToCurrent({ type: 'share', share, text: '' }, share.title || 'Shared content');
  };

  const reactToMessage = async (message, emoji) => {
    if (!message?.id || String(message.id).startsWith('temp-')) return;
    const reactions = { ...(message.reactions || {}) };
    if (reactions[me] === emoji) delete reactions[me];
    else reactions[me] = emoji;
    setMsgs((list) => (list || []).map((x) => (String(x.id) === String(message.id) ? { ...x, reactions } : x)));
    setMenuForId(null);
    await patchMessage(convId, message.id, { reactions }).catch(() => {});
  };

  const editMessage = async (message) => {
    const text = editText.trim();
    if (!text || !message?.id) return;
    setEditingId(null);
    setMsgs((list) => (list || []).map((x) => (String(x.id) === String(message.id) ? { ...x, text, editedAt: Date.now() } : x)));
    await patchMessage(convId, message.id, { text, editedAt: Date.now() }).catch(() => {});
  };

  const deleteEveryone = async (message) => {
    if (!window.confirm('Unsend this message for everyone?')) return;
    setMenuForId(null);
    const ok = await deleteMessage(convId, message.id);
    if (ok) setMsgs((list) => (list || []).filter((x) => String(x.id) !== String(message.id)));
    else setActionError('Could not unsend that message. Please try again.');
  };

  const openForward = async (message) => {
    setForwardFor(message);
    setMenuForId(null);
    const convs = await getConversations(me).catch(() => []);
    setForwardConvs(convs || []);
  };

  const forwardMessage = async (target) => {
    const source = forwardFor;
    if (!source || !target?.withUsername) return;
    const targetConvId = target.id && !String(target.id).includes(':') ? target.id : conversationId(me, target.withUsername);
    const ts = Date.now();
    const record = {
      from: me, ownerId: me, createdAt: ts, status: 'sent',
      type: source.type || 'text', text: source.text || '',
      ...(source.image ? { image: source.image } : {}),
      ...(source.video ? { video: source.video } : {}),
      ...(source.audio ? { audio: source.audio } : {}),
      ...(source.file ? { file: source.file } : {}),
      ...(source.location ? { location: source.location } : {}),
      ...(source.share ? { share: source.share } : {}),
      forwardedFrom: { from: source.from, at: source.createdAt || ts },
    };
    try {
      await sendMessage(targetConvId, record);
      patchConversation(me, targetConvId, { withUsername: target.withUsername, withName: target.withName || target.withUsername, avatar: target.avatar || '', lastMessage: messagePreview(record), lastFrom: me, lastAt: ts, unreadCount: 0 });
      const existing = await getConversation(target.withUsername, targetConvId).catch(() => null);
      patchConversation(target.withUsername, targetConvId, { withUsername: me, withName: session?.name || me, avatar: session?.avatar || '', lastMessage: messagePreview(record), lastFrom: me, lastAt: ts, unreadCount: (existing?.unreadCount || 0) + 1 });
      notifyUnreadChanged();
      setForwardFor(null);
    } catch {
      setActionError('Could not forward that message. Please try again.');
    }
  };

  const submitReport = async () => {
    const base = { reporterUsername: me, reason: reportReason, createdAt: Date.now() };
    const saved = reportOpen?.messageId
      ? await createReport({ ...base, targetType: 'message', targetUsername: otherUsername, conversationId: convId, messageId: reportOpen.messageId })
      : await createReport({ ...base, targetType: 'user', targetUsername: otherUsername, conversationId: convId });
    setReportOpen(null);
    setInfoOpen(false);
    setMenuForId(null);
    setActionError(saved ? '' : 'Could not submit that report. Please try again.');
    if (saved) window.alert('Report submitted. Thank you — our team will review it.');
  };

  const toggleBlock = () => {
    toggleMuteAuthor(otherUsername, session?.id || null);
    setInfoOpen(false);
  };

  // Auto-grow the composer up to a cap; beyond it the textarea scrolls internally.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
  }, [draft]);

  if (!session) {
    return (
      <div className="chat-pane">
        <div className="grid flex-1 place-items-center"><div className="skeleton" style={{ width: '70%', minHeight: 200 }} /></div>
      </div>
    );
  }

  if (!other) {
    return (
      <div className="chat-pane">
        <div className="chat-scroll"><div className="skeleton" style={{ minHeight: 60, width: '55%' }} /><div className="skeleton" style={{ minHeight: 60, width: '45%', marginLeft: 'auto' }} /></div>
      </div>
    );
  }

  const displayMsgs = msgs ? msgs.filter((m) => !hiddenIds.has(String(m.id))) : null;
  const visibleMsgs = displayMsgs ? displayMsgs.slice(-visibleCount) : displayMsgs;
  const hiddenOlderCount = displayMsgs ? Math.max(0, displayMsgs.length - visibleMsgs.length) : 0;

  const lastMineIdx = msgs ? msgs.reduce((acc, m, i) => (m.mine ? i : acc), -1) : -1;
  const statusOf = (m) => {
    if (!m.mine) return null;
    const readAt = theirMeta?.lastReadAt || 0;
    const delAt = theirMeta?.lastDeliveredAt || 0;
    if (readAt && m.createdAt <= readAt) return 'seen';
    if (delAt && m.createdAt <= delAt) return 'delivered';
    return 'sent';
  };
  const lastStatus = lastMineIdx >= 0 ? statusOf(msgs[lastMineIdx]) : null;

  return (
    <div className="chat-pane" ref={paneRef}>
      <div className="chat-head">
        {showBack && (
          <Link href="/messages" className="grid h-9 w-9 place-items-center rounded-full hover:bg-[var(--g100)]" aria-label="Back to message list"><ArrowLeft size={19} /></Link>
        )}
        <Link href={`/profile/${other.username}`} className="flex min-w-0 items-center gap-3">
          <span className="relative">
            <Avatar name={other.name} src={other.avatar} size={42} />
            {onlineNow && <span className="online-dot" aria-hidden="true" />}
          </span>
          <span className="min-w-0 text-left">
            <b className="block truncate text-[15px] text-[var(--ink)] hover:text-[var(--g700)]">{other.name}</b>
            <small className="block truncate text-[12px] text-[var(--ink3)]">
              {typingOther ? <span className="font-bold text-[var(--g700)]">{other.name.split(' ')[0]} is typing…</span>
                : onlineNow ? <span>Active now</span>
                : presence?.lastSeen ? <>Last active {timeAgo(presence.lastSeen)} · @{other.username}</>
                : <>@{other.username}</>}
            </small>
          </span>
        </Link>
        <button type="button" className="chat-head-more" aria-label="Conversation information and safety options" onClick={() => setInfoOpen(true)}>
          <MoreHorizontal size={20} />
        </button>
      </div>

      <div className="chat-scroll-wrap">
      <div className="chat-scroll" ref={scrollRef} onScroll={onListScroll}>
        {msgs === null ? (
          <div className="grid gap-3">
            <div className="skeleton" style={{ minHeight: 50, width: '55%' }} />
            <div className="skeleton" style={{ minHeight: 50, width: '45%', marginLeft: 'auto' }} />
            <div className="skeleton" style={{ minHeight: 44, width: '35%' }} />
          </div>
        ) : displayMsgs.length === 0 ? (
          <div className="chat-empty">
            <Avatar name={other.name} src={other.avatar} size={84} />
            <b>{other.name}</b>
            <small>You are friends on Merit. · this is the start of the conversation</small>
          </div>
        ) : (
          <div className="chat-scroll-inner">
            {hiddenOlderCount > 0 && (
              <button type="button" className="chat-load-older" onClick={loadOlder}>
                Load older messages ({hiddenOlderCount} more)
              </button>
            )}
            {visibleMsgs.map((m, vi) => {
              const i = displayMsgs.length - visibleMsgs.length + vi;
              const showDate = i === 0 || !sameDay(displayMsgs[i - 1].createdAt || 0, m.createdAt || 0);
              const grouped = i > 0 && displayMsgs[i - 1].mine === m.mine && !showDate;
              const next = displayMsgs[i + 1];
              const isLastOfGroup = !next || next.mine !== m.mine || !sameDay(next.createdAt || 0, m.createdAt || 0);
              const groupClass = !grouped && !isLastOfGroup ? 'g-first' : grouped && !isLastOfGroup ? 'g-mid' : grouped && isLastOfGroup ? 'g-last' : '';
              const reactions = Object.entries(m.reactions || {}).filter(([, v]) => v);
              const menuOpen = menuForId === String(m.id);
              return (
                <div key={m.id || i} className={`chat-msg-wrap ${m.mine ? 'mine' : 'theirs'}`}>
                  {showDate && (
                    <div className="chat-date-chip">
                      {sameDay(m.createdAt || 0, Date.now())
                        ? 'Today'
                        : sameDay(m.createdAt || 0, Date.now() - 86400000)
                          ? 'Yesterday'
                          : new Date(m.createdAt || Date.now()).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </div>
                  )}
                  <div className={`chat-msg ${m.mine ? 'mine' : 'theirs'} ${grouped ? 'grouped' : ''} ${groupClass}`} title={m.createdAt ? new Date(m.createdAt).toLocaleString('en-US') : ''}>
                    {m.replyTo && <div className="chat-reply-quote"><small>{m.replyTo.from === me ? 'You' : other.name}</small><span>{messagePreview(m.replyTo) || m.replyTo.text}</span></div>}
                    {editingId === String(m.id) ? (
                      <span className="chat-edit-box">
                        <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={2} aria-label="Edit message" autoFocus />
                        <span>
                          <button type="button" onClick={() => editMessage(m)}>Save</button>
                          <button type="button" onClick={() => setEditingId(null)}>Cancel</button>
                        </span>
                      </span>
                    ) : (
                      <MessageBody message={m} />
                    )}
                    {m.editedAt && <small className="chat-edited-label">Edited</small>}
                  </div>
                  {reactions.length > 0 && (
                    <span className="chat-reactions">{[...new Set(reactions.map(([, v]) => v))].join('')} {reactions.length}</span>
                  )}
                  {isLastOfGroup && m.createdAt ? (
                    <span className="chat-time">{new Date(m.createdAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
                  ) : null}
                  <button
                    type="button"
                    className="chat-msg-menu-btn"
                    aria-label="Message actions"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuForId(menuOpen ? null : String(m.id))}
                  >
                    <ChevronDown size={15} />
                  </button>
                  {menuOpen && (
                    <div className="chat-msg-menu" role="menu" aria-label="Message actions">
                      <div className="chat-msg-emoji-row">
                        {EMOJIS.map((emoji) => (
                          <button key={emoji} type="button" onClick={() => reactToMessage(m, emoji)} aria-label={`React with ${emoji}`}>{emoji}</button>
                        ))}
                      </div>
                      <button type="button" role="menuitem" onClick={() => { setReplyTo(m); setMenuForId(null); inputRef.current?.focus(); }}><Reply size={15} /> Reply</button>
                      <button type="button" role="menuitem" onClick={() => openForward(m)}><Share2 size={15} /> Forward</button>
                      {(m.type || 'text') === 'text' && (
                        <button type="button" role="menuitem" onClick={() => { navigator.clipboard?.writeText(m.text || '').catch(() => {}); setMenuForId(null); }}><Copy size={15} /> Copy text</button>
                      )}
                      {m.mine && (m.type || 'text') === 'text' && (
                        <button type="button" role="menuitem" onClick={() => { setEditingId(String(m.id)); setEditText(m.text || ''); setMenuForId(null); }}><Pencil size={15} /> Edit</button>
                      )}
                      {m.mine ? (
                        <button type="button" role="menuitem" className="is-danger" onClick={() => deleteEveryone(m)}><Trash2 size={15} /> Unsend for everyone</button>
                      ) : (
                        <button type="button" role="menuitem" onClick={() => { hideMessageLocally(String(m.id)); setMenuForId(null); }}><Trash2 size={15} /> Delete for me</button>
                      )}
                      <button type="button" role="menuitem" onClick={() => { setReportOpen({ messageId: m.id }); setMenuForId(null); }}><Flag size={15} /> Report message</button>
                    </div>
                  )}
                  {i === lastMineIdx && <SeenIndicator status={statusOf(m)} at={m.createdAt} otherName={other.name} otherAvatar={other.avatar} />}
                </div>
              );
            })}
            {typingOther && (
              <div className="chat-msg theirs typing-bubble" aria-label={`${other.name} is typing`}>
                <span /><span /><span />
              </div>
            )}
          </div>
        )}
      </div>
      {pendingBelow > 0 && (
        <button type="button" className="chat-jump-latest" onClick={scrollToLatest}>
          ↓ {pendingBelow} new message{pendingBelow > 1 ? 's' : ''}
        </button>
      )}
      </div>

      {replyTo && (
        <div className="chat-reply-bar">
          <span>Replying to <b>{replyTo.mine ? 'yourself' : other.name}</b>: {messagePreview(replyTo) || replyTo.text}</span>
          <button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X size={15} /></button>
        </div>
      )}
      {tray.length > 0 && (
        <div className="chat-tray" aria-label="Attachments waiting to send">
          {tray.map((item, idx) => (
            <span key={`${item.file.name}-${idx}`} className="chat-tray-item">
              {item.kind === 'image' && item.url ? <img src={item.url} alt="" /> : item.kind === 'video' ? <Clapperboard size={18} /> : <FileText size={18} />}
              <small>{item.file.name}</small>
              <button type="button" aria-label={`Remove ${item.file.name}`} onClick={() => { if (item.url) URL.revokeObjectURL(item.url); setTray((t) => t.filter((_, i) => i !== idx)); }}><X size={13} /></button>
            </span>
          ))}
          <button type="button" className="chat-tray-send" disabled={!!mediaBusy} onClick={sendTrayMedia}>
            {mediaBusy ? <><Loader2 size={15} className="animate-spin" /> Uploading {mediaProgress}%</> : 'Send attachments'}
          </button>
        </div>
      )}
      {recording && (
        <div className="chat-recording-bar" role="status">
          <span className="rec-dot" /> Recording voice message · {Math.floor(recSeconds / 60)}:{String(recSeconds % 60).padStart(2, '0')}
          <button type="button" onClick={() => stopRecording(false)}>Cancel</button>
          <button type="button" onClick={() => stopRecording(true)}>Send voice message</button>
        </div>
      )}
      {attachOpen && (
        <div className="chat-attach-panel" aria-label="Attachments and sharing">
          <button type="button" onClick={() => photoInputRef.current?.click()}><ImagePlus size={18} /> Photos</button>
          <button type="button" onClick={() => videoInputRef.current?.click()}><Video size={18} /> Video</button>
          <button type="button" onClick={() => { setAttachOpen(false); startRecording(); }}><Mic size={18} /> Voice message</button>
          <button type="button" onClick={() => fileInputRef.current?.click()}><FileText size={18} /> File</button>
          <button type="button" onClick={shareCurrentLocation} disabled={mediaBusy === 'location'}><MapPin size={18} /> Current location</button>
          <button type="button" onClick={openSharePicker}><Share2 size={18} /> Share Merit content</button>
        </div>
      )}
      {emojiOpen && (
        <div className="chat-emoji-panel" aria-label="Emoji picker">
          {['😀', '😂', '❤️', '👍', '🙏', '😮', '😢', '🎉', '🔥', '✨'].map((emoji) => (
            <button key={emoji} type="button" onClick={() => { const next = `${draft}${emoji}`; setDraft(next); persistDraft(next); inputRef.current?.focus(); }}>{emoji}</button>
          ))}
        </div>
      )}
      {actionError && <p className="form-error chat-action-error" role="alert">{actionError}</p>}
      {isBlocked ? (
        <div className="chat-blocked-bar">
          <span>You blocked {other.name}. Messages are paused.</span>
          <button type="button" onClick={toggleBlock}>Unblock</button>
        </div>
      ) : (
        <form onSubmit={send} className="chat-input-row">
          <button type="button" className="chat-tool-btn" aria-label="Attachments and sharing" aria-expanded={attachOpen} onClick={() => { setAttachOpen((v) => !v); setEmojiOpen(false); }}><Plus size={20} /></button>
          <input ref={photoInputRef} type="file" accept="image/*" multiple className="hidden" aria-label="Choose photos"
            onChange={(e) => { const files = [...(e.target.files || [])]; e.target.value=''; setTray((t) => [...t, ...files.map((file) => ({ file, kind: 'image', url: URL.createObjectURL(file) }))]); setAttachOpen(false); }} />
          <input ref={videoInputRef} type="file" accept="video/*" className="hidden" aria-label="Choose a video"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value=''; if (file) setTray((t) => [...t, { file, kind: 'video' }]); setAttachOpen(false); }} />
          <input ref={fileInputRef} type="file" className="hidden" aria-label="Choose a file"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value=''; if (file) setTray((t) => [...t, { file, kind: 'file' }]); setAttachOpen(false); }} />
          <textarea
            ref={inputRef}
            value={draft}
            onChange={onDraftChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={`Message ${other.name}...`}
            aria-label="Write a message"
            maxLength={1000}
            rows={1}
          />
          <button type="button" className="chat-tool-btn" aria-label="Emoji" aria-expanded={emojiOpen} onClick={() => { setEmojiOpen((v) => !v); setAttachOpen(false); }}><Smile size={20} /></button>
          {!draft.trim() && !tray.length && (
            <button type="button" className="chat-tool-btn" aria-label="Record a voice message" disabled={recording} onClick={startRecording}><Mic size={19} /></button>
          )}
          <button type="submit" className="chat-send" disabled={(!draft.trim() && !tray.length) || sending || !!mediaBusy} aria-label="Send message">
            {sending || mediaBusy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
          </button>
        </form>
      )}

      {infoOpen && (
        <div className="chat-modal-backdrop" onClick={() => setInfoOpen(false)}>
          <div className="chat-modal" role="dialog" aria-modal="true" aria-label="Conversation information" onClick={(e) => e.stopPropagation()}>
            <div className="chat-modal-head"><b>{other.name}</b><button type="button" aria-label="Close" onClick={() => setInfoOpen(false)}><X size={17} /></button></div>
            <Link href={`/profile/${other.username}`} className="chat-modal-row" onClick={() => setInfoOpen(false)}>View profile</Link>
            <button type="button" className="chat-modal-row" onClick={() => { setReportOpen({}); setInfoOpen(false); }}><Flag size={16} /> Report user</button>
            <button type="button" className="chat-modal-row is-danger" onClick={toggleBlock}>{isBlocked ? 'Unblock user' : 'Block user'}</button>
          </div>
        </div>
      )}

      {reportOpen && (
        <div className="chat-modal-backdrop" onClick={() => setReportOpen(null)}>
          <div className="chat-modal" role="dialog" aria-modal="true" aria-label="Report" onClick={(e) => e.stopPropagation()}>
            <div className="chat-modal-head"><b>{reportOpen.messageId ? 'Report message' : `Report ${other.name}`}</b><button type="button" aria-label="Close" onClick={() => setReportOpen(null)}><X size={17} /></button></div>
            <label className="field-label">Reason
              <select className="field-input" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                {REPORT_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
              </select>
            </label>
            <button type="button" className="primary-btn mt-3" onClick={submitReport}>Submit report</button>
          </div>
        </div>
      )}

      {forwardFor && (
        <div className="chat-modal-backdrop" onClick={() => setForwardFor(null)}>
          <div className="chat-modal" role="dialog" aria-modal="true" aria-label="Forward message" onClick={(e) => e.stopPropagation()}>
            <div className="chat-modal-head"><b>Forward message</b><button type="button" aria-label="Close" onClick={() => setForwardFor(null)}><X size={17} /></button></div>
            {forwardConvs.length === 0 ? <p className="chat-modal-empty">No other conversations yet.</p> : forwardConvs.filter((c) => c.withUsername !== otherUsername).map((c) => (
              <button key={c.id} type="button" className="chat-modal-row" onClick={() => forwardMessage(c)}>
                <Avatar name={c.withName} src={c.avatar} size={36} /><span className="min-w-0"><b>{c.withName}</b><small>{c.lastMessage || ''}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}

      {shareOpen && (
        <div className="chat-modal-backdrop" onClick={() => setShareOpen(false)}>
          <div className="chat-modal chat-share-modal" role="dialog" aria-modal="true" aria-label="Share Merit content" onClick={(e) => e.stopPropagation()}>
            <div className="chat-modal-head"><b>Share Merit content</b><button type="button" aria-label="Close" onClick={() => setShareOpen(false)}><X size={17} /></button></div>
            <input className="field-input" value={shareQuery} onChange={(e) => setShareQuery(e.target.value)} placeholder="Search posts, people, listings…" aria-label="Search content to share" />
            <div className="dashboard-filter-row mt-2">
              {[['posts', 'Posts'], ['reels', 'Reels'], ['profiles', 'Profiles'], ['listings', 'Listings']].map(([id, label]) => (
                <button key={id} type="button" className={`dashboard-filter ${shareTab === id ? 'is-active' : ''}`} onClick={() => setShareTab(id)}>{label}</button>
              ))}
            </div>
            <div className="chat-share-list">
              {shareTab === 'posts' && shareData.posts.filter((p) => !shareQuery || (p.text || '').toLowerCase().includes(shareQuery.toLowerCase())).slice(0, 20).map((p) => (
                <button key={p.id} type="button" className="chat-modal-row" onClick={() => sendShare({ kind: 'post', refId: String(p.id), title: (p.text || 'Photo post').slice(0, 80), subtitle: `@${p.username || ''}`, image: p.image || p.images?.[0] || '' })}>
                  {p.image ? <img src={p.image} alt="" className="chat-share-thumb-img" /> : <span className="chat-share-ico"><Share2 size={16} /></span>}
                  <span className="min-w-0"><b>{(p.text || 'Photo post').slice(0, 60)}</b><small>@{p.username}</small></span>
                </button>
              ))}
              {shareTab === 'reels' && shareData.reels.filter((r) => !shareQuery || (r.caption || '').toLowerCase().includes(shareQuery.toLowerCase())).slice(0, 20).map((r) => (
                <button key={r.videoId} type="button" className="chat-modal-row" onClick={() => sendShare({ kind: 'reel', refId: String(r.videoId), title: (r.caption || 'Reel').slice(0, 80), subtitle: `@${r.ownerUsername || ''}`, image: r.thumbnailUrl || '' })}>
                  {r.thumbnailUrl ? <img src={r.thumbnailUrl} alt="" className="chat-share-thumb-img" /> : <span className="chat-share-ico"><Clapperboard size={16} /></span>}
                  <span className="min-w-0"><b>{(r.caption || 'Reel').slice(0, 60)}</b><small>@{r.ownerUsername}</small></span>
                </button>
              ))}
              {shareTab === 'profiles' && shareData.users.filter((u) => !shareQuery || `${u.name} ${u.username}`.toLowerCase().includes(shareQuery.toLowerCase())).slice(0, 20).map((u) => (
                <button key={u.username} type="button" className="chat-modal-row" onClick={() => sendShare({ kind: 'profile', refId: u.username, title: u.name || u.username, subtitle: `@${u.username}`, image: u.avatar || '' })}>
                  <Avatar name={u.name} src={u.avatar} size={36} /><span className="min-w-0"><b>{u.name}</b><small>@{u.username}</small></span>
                </button>
              ))}
              {shareTab === 'listings' && shareData.listings.filter((l) => !shareQuery || (l.title || '').toLowerCase().includes(shareQuery.toLowerCase())).slice(0, 20).map((l) => (
                <button key={l.id} type="button" className="chat-modal-row" onClick={() => sendShare({ kind: 'listing', refId: String(l.id), title: l.title || 'Listing', subtitle: `৳${l.price || ''} · ${l.sellerName || l.location || ''}`, image: l.images?.[0] || l.image || '' })}>
                  {(l.images?.[0] || l.image) ? <img src={l.images?.[0] || l.image} alt="" className="chat-share-thumb-img" /> : <span className="chat-share-ico"><Share2 size={16} /></span>}
                  <span className="min-w-0"><b>{l.title}</b><small>৳{l.price}</small></span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
