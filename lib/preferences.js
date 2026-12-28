'use client';
import { useEffect, useState } from 'react';
import { patchUser } from './db';

const PREFS_KEY = 'deshbook-preferences';
const PREFS_EVENT = 'deshbook-prefs-changed';
const SAVED_KEY = 'deshbook-saved-posts';
const SAVED_EVENT = 'deshbook-saved-changed';
const PIN_KEY = 'deshbook-pinned-posts';

export const DEFAULT_PREFS = {
  theme: 'light',            // 'light' | 'dark' | 'system'
  fontSize: 'normal',        // 'compact' | 'normal' | 'large'
  reducedMotion: false,
  numberFormat: 'en',        // 'en' (1,2,3) | 'bn' (Bengali digits), default English as requested
  feedMode: 'balanced',      // 'balanced' | 'fresh' | 'viral' | 'friends'
  exploreRatio: 30,          // 0..60 (% discovery/unseen weave)
  showReasons: true,
  defaultAudience: 'public', // 'public' | 'friends' | 'only_me'
  showOnlineStatus: true,
  showMyReactions: true,
  mutedAuthors: [],
  notifPrefs: {
    reactions: true,
    comments: true,
    shares: true,
    posts: true,
    messages: true,
  },
};

export function loadPrefs() {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (!raw) return DEFAULT_PREFS;
    return {
      ...DEFAULT_PREFS,
      ...raw,
      mutedAuthors: Array.isArray(raw.mutedAuthors) ? raw.mutedAuthors : [],
      notifPrefs: { ...DEFAULT_PREFS.notifPrefs, ...(raw.notifPrefs || {}) },
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function applyPrefsToDOM(prefs) {
  if (typeof document === 'undefined') return;
  const p = prefs || loadPrefs();
  const root = document.documentElement;
  const resolvedTheme =
    p.theme === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : (p.theme === 'dark' ? 'dark' : 'light');
  root.setAttribute('data-theme', resolvedTheme);
  root.setAttribute('data-font', p.fontSize || 'normal');
  root.setAttribute('data-motion', p.reducedMotion ? 'reduce' : 'full');
}

export function savePrefs(patch, userId = null) {
  const current = loadPrefs();
  const next = {
    ...current,
    ...patch,
    notifPrefs: patch.notifPrefs ? { ...current.notifPrefs, ...patch.notifPrefs } : current.notifPrefs,
  };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {}
  applyPrefsToDOM(next);
  try { window.dispatchEvent(new Event(PREFS_EVENT)); } catch {}
  if (userId && !String(userId).startsWith('seed-')) {
    patchUser(userId, { settings: next }).catch(() => {});
  }
  return next;
}

export function usePrefs() {
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  useEffect(() => {
    const read = () => setPrefs(loadPrefs());
    read();
    window.addEventListener(PREFS_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(PREFS_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return prefs;
}

export function toggleMuteAuthor(username, userId = null) {
  const clean = String(username || '').toLowerCase();
  if (!clean) return loadPrefs();
  const prefs = loadPrefs();
  const exists = prefs.mutedAuthors.some((u) => u.toLowerCase() === clean);
  const mutedAuthors = exists
    ? prefs.mutedAuthors.filter((u) => u.toLowerCase() !== clean)
    : [...prefs.mutedAuthors, username];
  return savePrefs({ mutedAuthors }, userId);
}

// ---------- Saved / Bookmarked Posts ----------
export function getSavedPostIds() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

export function toggleSavedPost(postId) {
  const id = String(postId);
  const current = getSavedPostIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((x) => x !== id) : [id, ...current];
  try { localStorage.setItem(SAVED_KEY, JSON.stringify(next)); } catch {}
  try { window.dispatchEvent(new Event(SAVED_EVENT)); } catch {}
  return !exists;
}

export function useSavedPosts() {
  const [ids, setIds] = useState([]);
  useEffect(() => {
    const read = () => setIds(getSavedPostIds());
    read();
    window.addEventListener(SAVED_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(SAVED_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);
  return ids;
}

// ---------- Pinned Post per User ----------
export function getPinnedPostId(username) {
  if (typeof window === 'undefined' || !username) return '';
  try {
    const map = JSON.parse(localStorage.getItem(PIN_KEY) || '{}');
    return map[String(username).toLowerCase()] || '';
  } catch { return ''; }
}

export function setPinnedPostId(username, postId) {
  if (!username) return '';
  const key = String(username).toLowerCase();
  try {
    const map = JSON.parse(localStorage.getItem(PIN_KEY) || '{}');
    if (postId) map[key] = String(postId);
    else delete map[key];
    localStorage.setItem(PIN_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('deshbook-pin-changed'));
  } catch {}
  return postId || '';
}

// ---------- Number Formatter (respects user preference, defaults to English 1,2) ----------
export function formatCount(n, fmt) {
  const val = Number(n ?? 0);
  const mode = fmt || (typeof window !== 'undefined' ? loadPrefs().numberFormat : 'en');
  let str;
  if (val >= 1000000) str = `${(val / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  else if (val >= 10000) str = `${(val / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  else str = String(val);
  if (mode === 'bn') return str.replace(/\d/g, (d) => '\u09e6\u09e7\u09e8\u09e9\u09ea\u09eb\u09ec\u09ed\u09ee\u09ef'[+d]);
  return str;
}
