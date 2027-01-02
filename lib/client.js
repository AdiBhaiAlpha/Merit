'use client';
import { useEffect, useState } from 'react';
import { getConversations, getNotifications, getPresence, patchUser } from './db';
import { isNativeApp } from './platform/bridge';

// ---------- Session (localStorage + cookie mirror) ----------
// The cookie mirror lets the Next.js proxy (proxy.js) check login state on
// every request and decide: allow, or redirect to /login?next=<original page>.
const SESSION_KEY = 'deshbook-session';
const SESSION_COOKIE = 'deshbook_session';
const SESSION_EVENT = 'deshbook-session-changed';
const ACCOUNTS_KEY = 'deshbook-saved-accounts';

export function getSavedAccounts() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

function upsertSavedAccount(user) {
  if (!user?.username || typeof window === 'undefined') return;
  try {
    const pub = toSession(user);
    const list = getSavedAccounts().filter((a) => a.username?.toLowerCase() !== pub.username?.toLowerCase());
    const next = [{ ...pub, lastActiveAt: Date.now() }, ...list].slice(0, 6);
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
  } catch {}
}

export function switchSavedAccount(username) {
  const acc = getSavedAccounts().find((a) => a.username?.toLowerCase() === String(username).toLowerCase());
  if (!acc) return null;
  setSession(acc);
  return acc;
}

export function removeSavedAccount(username) {
  try {
    const next = getSavedAccounts().filter((a) => a.username?.toLowerCase() !== String(username).toLowerCase());
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SESSION_EVENT));
    return next;
  } catch { return []; }
}

function writeCookie(user) {
  if (typeof document === 'undefined') return;
  if (user) {
    const pub = { id: user.id, name: user.name, username: user.username, avatar: user.avatar || '', anonymousUntil: user.anonymousUntil || 0, anonymousId: user.anonymousId || '' };
    document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(pub))}; path=/; max-age=2592000; SameSite=Lax`;
  } else {
    document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  }
}

function cookieUser() {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]*)`));
  if (!m) return null;
  try { return JSON.parse(decodeURIComponent(m[1])); } catch { return null; }
}

export function getSession() {
  try {
    const local = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (local) { if (!cookieUser()) writeCookie(local); return local; }
  } catch {}
  const fromCookie = cookieUser();
  if (fromCookie) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(fromCookie)); } catch {}
  }
  return fromCookie;
}

export function setSession(user) {
  if (user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    upsertSavedAccount(user);
  } else {
    localStorage.removeItem(SESSION_KEY);
  }
  writeCookie(user);
  window.dispatchEvent(new Event(SESSION_EVENT));
}

export function useSession() {
  const [user, setUser] = useState(null);
  useEffect(() => {
    const read = () => setUser(getSession());
    read();
    window.addEventListener(SESSION_EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(SESSION_EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  return user;
}

// Three-state auth for UI that must never flash guest prompts while the
// session is still being read: 'loading' | 'in' | 'out'.
export function useAuthState() {
  const [state, setState] = useState('loading');
  useEffect(() => {
    const read = () => setState(getSession() ? 'in' : 'out');
    read();
    window.addEventListener(SESSION_EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(SESSION_EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  return state;
}

/** True when running as an installed app (PWA standalone / TWA), not a browser tab. */
export function isStandaloneApp() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.navigator.standalone === true ||
    (document.referrer || '').startsWith('android-app://')
  );
}

/** Only allow internal continuation paths like "/settings", never external URLs. */
export function sanitizeNext(next, fallback = '/') {
  if (typeof next !== 'string') return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/login') || next.startsWith('/register')) return fallback;
  return next;
}

// ---------- Password hashing (SHA-256, temporary demo-grade) ----------
export async function hashPassword(password) {
  const data = new TextEncoder().encode('deshbook::' + password);
  try {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 5381;
    for (const ch of 'deshbook::' + password) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
    return 'djb2-' + h.toString(16);
  }
}

// ---------- Following (local, temporary) ----------
const FOLLOW_KEY = 'deshbook-following';
export function getFollowing() {
  try { return JSON.parse(localStorage.getItem(FOLLOW_KEY) || '[]'); }
  catch { return []; }
}
export function toggleFollowing(username) {
  const list = getFollowing();
  const next = list.includes(username) ? list.filter((u) => u !== username) : [...list, username];
  localStorage.setItem(FOLLOW_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event('deshbook-following-changed'));
  try {
    const s = getSession();
    if (s?.id) {
      fetch(`${getApiBase()}/api/db/users/${s.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ following: next }) }).catch(() => {});
    }
  } catch {}
  return next;
}
export function useFollowing() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const read = () => setList(getFollowing());
    read();
    window.addEventListener('deshbook-following-changed', read);
    return () => window.removeEventListener('deshbook-following-changed', read);
  }, []);
  return list;
}

// ---------- Pinned shortcuts (explicit favorites only; never from Follow) ----------
const PIN_KEY = 'merit-pinned-users';
export function getPinnedUsers() {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); } catch { return []; }
}
export function togglePinnedUser(username) {
  const list = getPinnedUsers();
  const next = list.includes(username) ? list.filter((u) => u !== username) : [...list, username];
  try { localStorage.setItem(PIN_KEY, JSON.stringify(next)); } catch {}
  window.dispatchEvent(new Event('merit-pinned-changed'));
  return next;
}
export function usePinnedUsers() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const read = () => setList(getPinnedUsers());
    read();
    window.addEventListener('merit-pinned-changed', read);
    return () => window.removeEventListener('merit-pinned-changed', read);
  }, []);
  return list;
}

// ---------- ImgBB upload (via /api/upload server proxy, direct URL back) ----------
// Inside the bundled Android APK (appassets.androidplatform.net), relative /api/upload
// doesn't exist locally, so it seamlessly routes to the live production site API.
export function getApiBase() {
  if (isNativeApp()) {
    return (process.env.NEXT_PUBLIC_SITE_URL || 'https://merit.asf.run').replace(/\/$/, '');
  }
  return '';
}

function mapUploadErrorMessage(status, code, serverMsg) {
  if (code === 'FILE_TOO_LARGE' || status === 413) return 'This image is too large. Please choose an image under 32MB.';
  if (code === 'INVALID_MEDIA_TYPE' || status === 415) return 'Only JPG, PNG, WebP, GIF, or HEIC images are supported.';
  if (code === 'AUTH_REQUIRED' || status === 401) return 'Please sign in again to upload this image.';
  if (code === 'UPLOAD_AUTHORIZATION_FAILED' || status === 403) return 'Upload permission was denied. Please try again later.';
  if (code === 'RATE_LIMITED' || status === 429) return 'Too many uploads right now. Please wait a moment and try again.';
  if (code === 'NETWORK_TIMEOUT' || status === 504) return 'Your internet connection timed out. Please try again.';
  if (code === 'UPLOAD_CONFIG_MISSING' || status >= 500) return 'Image upload service is temporarily unavailable.';
  return serverMsg || 'We could not upload your image. Please try again.';
}

// Downscale oversized JPEG/PNG uploads before they leave the device, so a
// 19 MB / 6120px phone photo never becomes the stored original (that was
// the homepage LCP: a single 18.8 MB post image). Proportional resize only;
// transparent PNGs stay PNG, opaque images become JPEG q0.85 (alpha is
// sampled on a 32px probe). Any failure (HEIC, GIF, ancient browser) uploads
// the original file untouched.
async function downscaleForUpload(file, maxDimension = 1920) {
  if (!file || (file.type !== 'image/jpeg' && file.type !== 'image/png')) return file;
  let bitmap = null;
  let objectUrl = null;
  try {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      bitmap = await new Promise((resolve, reject) => {
        const probe = new Image();
        objectUrl = URL.createObjectURL(file);
        probe.onload = () => resolve(probe);
        probe.onerror = reject;
        probe.src = objectUrl;
      });
    }
    const iw = bitmap.width;
    const ih = bitmap.height;
    if (!iw || !ih) return file;
    const scale = Math.min(1, maxDimension / Math.max(iw, ih));
    const oversizedBytes = file.size > 4 * 1024 * 1024;
    const heavyPng = file.type === 'image/png' && file.size > 1500000;
    if (scale >= 1 && !oversizedBytes && !heavyPng) return file;
    const w = Math.max(1, Math.round(iw * scale));
    const h = Math.max(1, Math.round(ih * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    let keepPng = false;
    if (file.type === 'image/png') {
      try {
        const sample = document.createElement('canvas');
        const sw = 32;
        const sh = Math.max(1, Math.round((32 * ih) / iw));
        sample.width = sw;
        sample.height = sh;
        const sctx = sample.getContext('2d');
        sctx.drawImage(bitmap, 0, 0, sw, sh);
        const data = sctx.getImageData(0, 0, sw, sh).data;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 250) { keepPng = true; break; }
        }
      } catch {}
    }
    if (!keepPng) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(bitmap, 0, 0, w, h);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, keepPng ? 'image/png' : 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}${keepPng ? '.png' : '.jpg'}`, { type: keepPng ? 'image/png' : 'image/jpeg' });
  } catch {
    return file;
  } finally {
    try { bitmap?.close?.(); } catch {}
    if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch {} }
  }
}

export async function uploadImage(file, { operation = 'image_upload', userId = '', maxDimension = 1920 } = {}, _attempt = 0) {
  if (!file) {
    const err = new Error('Please choose an image file first.');
    err.code = 'MEDIA_UNAVAILABLE';
    throw err;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const err = new Error('Your internet connection was interrupted.');
    err.code = 'NETWORK_OFFLINE';
    throw err;
  }
  if (file.size > 32 * 1024 * 1024) {
    const err = new Error('This image is too large. Please choose an image under 32MB.');
    err.code = 'FILE_TOO_LARGE';
    throw err;
  }
  const preparedFile = _attempt > 0 ? file : await downscaleForUpload(file, maxDimension);
  const form = new FormData();
  form.append('image', preparedFile);
  form.append('operation', String(operation || 'image_upload').slice(0, 40));
  if (userId) form.append('userId', String(userId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48));

  const apiBase = getApiBase();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  let res;
  try {
    res = await fetch(`${apiBase}/api/upload`, {
      method: 'POST',
      body: form,
      headers: { 'X-Merit-Operation': String(operation || 'image_upload').slice(0, 40) },
      signal: controller.signal,
    });
  } catch (fetchErr) {
    clearTimeout(timer);
    const isAbort = fetchErr?.name === 'AbortError';
    const msg = isAbort
      ? 'Your internet connection timed out. Please try again.'
      : 'Your internet connection was interrupted.';
    console.warn('[upload]', { operation, stage: 'fetch', code: isAbort ? 'NETWORK_TIMEOUT' : 'NETWORK_ERROR', attempt: _attempt });
    if (_attempt < 1) return uploadImage(preparedFile, { operation, userId, maxDimension }, _attempt + 1);
    const err = new Error(msg);
    err.code = isAbort ? 'NETWORK_TIMEOUT' : 'NETWORK_ERROR';
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const rawText = await res.text().catch(() => '');
  let data = null;
  try { data = rawText ? JSON.parse(rawText) : null; } catch {}

  if (!res.ok || !data?.url) {
    const code = data?.code || (res.ok ? 'INVALID_UPLOAD_RESPONSE' : 'IMAGE_UPLOAD_FAILED');
    const msg = mapUploadErrorMessage(res.status, code, data?.error);
    console.warn('[upload]', {
      operation,
      stage: data?.stage || 'response',
      httpStatus: res.status,
      code,
      requestId: data?.requestId || '',
    });
    const err = new Error(msg);
    err.code = code;
    err.httpStatus = res.status;
    err.requestId = data?.requestId || '';
    // One retry for transient provider/network failures (ImgBB timeouts, 502s).
    if (_attempt < 1 && (res.status >= 502 || code === 'NETWORK_TIMEOUT')) {
      return uploadImage(preparedFile, { operation, userId, maxDimension }, _attempt + 1);
    }
    throw err;
  }
  return data.url;
}

// ---------- Misc ----------
export function timeAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return min === 1 ? '1 minute ago' : `${min} minutes ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return hr === 1 ? '1 hour ago' : `${hr} hours ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return day === 1 ? '1 day ago' : `${day} days ago`;
  return new Date(ts).toLocaleDateString('en-US');
}

export function initials(name = '') {
  return (name.trim()[0] || 'D').toUpperCase();
}


/** Unread totals for the header/sidebar dots. Facebook shows a dot (not a
 *  number) on the top nav; the dot disappears once the page is visited and
 *  its items are marked read. Polls + refreshes on focus / manual events. */
export function notifyUnreadChanged() {
  window.dispatchEvent(new Event('deshbook-unread-changed'));
}

export function useUnread(username) {
  const [counts, setCounts] = useState({ messages: 0, notifications: 0 });
  useEffect(() => {
    if (!username) { setCounts({ messages: 0, notifications: 0 }); return; }
    let alive = true;
    const load = async () => {
      try {
        const [convs, notes] = await Promise.all([
          getConversations(username).catch(() => []),
          getNotifications(username).catch(() => []),
        ]);
        if (!alive) return;
        setCounts({
          messages: convs.reduce((a, c) => a + (c.unreadCount || 0), 0),
          notifications: notes.filter((n) => !n.read).length,
        });
      } catch {}
    };
    load();
    const iv = setInterval(load, 15000);
    window.addEventListener('focus', load);
    window.addEventListener('deshbook-unread-changed', load);
    return () => {
      alive = false;
      clearInterval(iv);
      window.removeEventListener('focus', load);
      window.removeEventListener('deshbook-unread-changed', load);
    };
  }, [username]);
  return counts;
}


/** Real presence: polls presence/{username}. A user only counts as online
 *  when the DB says online AND the last heartbeat is < 60s old. If they
 *  closed the tab / logged out, lastSeen freezes and they show as offline. */
export function isOnline(presence) {
  return !!presence?.online && !!presence?.lastSeen && Date.now() - presence.lastSeen < 60000;
}

export function usePresence(username) {
  const [presence, setPresence] = useState(null);
  useEffect(() => {
    if (!username) { setPresence(null); return; }
    let alive = true;
    const load = async () => {
      const d = await getPresence(username).catch(() => null);
      if (!alive) return;
      setPresence((prev) => (prev?.lastSeen === d?.lastSeen && prev?.online === d?.online ? prev : d));
    };
    load();
    const iv = setInterval(load, 15000);
    return () => { alive = false; clearInterval(iv); };
  }, [username]);
  return presence;
}


// ---------- Anonymous mode (temporary, per session) ----------
// While active, everything the user does is published under
// "Anonymous user". The snapshot is taken at creation time, so activity
// stays anonymous forever, even after switching back to the real identity.
export const ANONYMOUS_NAME = 'Anonymous user';

export function isAnonymousSession(session) {
  return !!session?.anonymousUntil && session.anonymousUntil > Date.now();
}

export function toSession(user) {
  if (!user) return null;
  return {
    id: user.id, name: user.name, username: user.username, avatar: user.avatar || '',
    email: user.email || '', phone: user.phone || '',
    anonymousUntil: user.anonymousUntil || 0, anonymousId: user.anonymousId || '',
  };
}

export async function setAnonymousMode(on, hours = 24) {
  const session = getSession();
  if (!session) return null;
  const patch = on
    ? { anonymousUntil: Date.now() + hours * 3600000, anonymousId: session.anonymousId || `anon-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` }
    : { anonymousUntil: 0, anonymousId: '' };
  await patchUser(session.id, patch).catch(() => {});
  const next = { ...session, ...patch };
  setSession(next);
  return next;
}
