// Interest-learning signal store (client-side for now, mirrored to RTDB).
//
// Everything the user does emits a weighted signal into a long-lived
// InterestProfile: topics, authors, media type, reaction types, hours active,
// seen-post impression history (so refreshes surface fresh/unseen posts!),
// and a lightweight activity log for the Account Center.

const KEY = 'deshbook-interest-profile';
const SEEN_KEY = 'deshbook-seen-posts';
const META_KEY = 'deshbook-feed-meta';
const ACTIVITY_KEY = 'deshbook-activity-log';

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'this', 'that', 'are', 'you', 'your', 'have', 'has', 'was', 'were',
  'from', 'into', 'will', 'just', 'like', 'good', 'very', 'about',
  'of', 'and', 'in', 'that', 'no', 'not', 'is', 'will', 'does', 'i', 'my', 'you', 'he', 'she', 'this',
  'a', 'was', 'with', 'for', 'from', 'very', 'more', 'new', 'but', 'everyone',
]);

export function extractTopics(text = '') {
  const counts = {};
  String(text).toLowerCase().split(/[^\p{L}\p{N}_]+/u).forEach((w) => {
    if (w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)) counts[w] = (counts[w] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);
}

const emptyProfile = () => ({
  topics: {}, authors: {}, media: { photo: 1, text: 1 },
  reactions: {}, hours: Array(24).fill(0),
  negatives: { topics: {}, authors: {} },
  stats: { impressions: 0, reactions: 0, comments: 0, shares: 0, dwellMs: 0, skips: 0 },
  updatedAt: Date.now(), createdAt: Date.now(),
});

function decay(p) {
  const days = Math.max(0, (Date.now() - (p.updatedAt || Date.now())) / 86400000);
  if (days < 1) return p;
  const f = Math.exp(-days / 45);
  const dec = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v * f]).filter(([, v]) => v >= 0.02));
  p.topics = dec(p.topics); p.authors = dec(p.authors); p.reactions = dec(p.reactions);
  p.negatives.topics = dec(p.negatives.topics); p.negatives.authors = dec(p.negatives.authors);
  return p;
}

const asObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function normalizeProfile(raw = {}) {
  const base = emptyProfile();
  return {
    ...base,
    ...asObj(raw),
    topics: asObj(raw.topics),
    authors: asObj(raw.authors),
    reactions: asObj(raw.reactions),
    media: { ...base.media, ...asObj(raw.media) },
    negatives: {
      topics: asObj(raw.negatives?.topics),
      authors: asObj(raw.negatives?.authors),
    },
    stats: { ...base.stats, ...asObj(raw.stats) },
    hours: Array.isArray(raw.hours) && raw.hours.length === 24 ? raw.hours : Array(24).fill(0),
    updatedAt: Number(raw.updatedAt || base.updatedAt),
    createdAt: Number(raw.createdAt || base.createdAt),
  };
}

export function loadProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return emptyProfile();
    return decay(normalizeProfile(raw));
  } catch { return emptyProfile(); }
}

let syncTimer = null;
export function saveProfile(p) {
  p.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {}
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    try {
      const { getSession } = await import('./client');
      const session = getSession();
      if (!session?.username) return;
      const { rtdbPatchProfile } = await import('./signalsSync');
      await rtdbPatchProfile(session.username, p);
    } catch {}
  }, 1500);
}

export async function mergeRemoteProfile(username) {
  if (!username) return loadProfile();
  try {
    const { rtdbGetProfile } = await import('./signalsSync');
    const remote = await rtdbGetProfile(username);
    if (!remote) return loadProfile();
    const local = loadProfile();
    const remoteSafe = normalizeProfile(remote);
    const merged = emptyProfile();
    const mergeMap = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = Math.max(o[k] || 0, v || 0); return o; };
    merged.topics = mergeMap(local.topics, remoteSafe.topics);
    merged.authors = mergeMap(local.authors, remoteSafe.authors);
    merged.reactions = mergeMap(local.reactions, remoteSafe.reactions);
    merged.negatives = { topics: mergeMap(local.negatives.topics, remoteSafe.negatives.topics), authors: mergeMap(local.negatives.authors, remoteSafe.negatives.authors) };
    merged.hours = (local.hours || []).map((h, i) => Math.max(h || 0, remoteSafe.hours?.[i] || 0));
    merged.stats = { ...local.stats, ...remoteSafe.stats };
    merged.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(merged)); } catch {}
    return merged;
  } catch { return loadProfile(); }
}

// ---------- Seen / Impression Memory (makes every refresh feel fresh!) ----------
export function loadSeenPosts() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch { return {}; }
}

let seenWriteTimer = null;
let seenCache = null;

function flushSeen() {
  if (!seenCache) return;
  try {
    // Keep at most 400 most recent seen entries so localStorage stays tiny.
    const entries = Object.entries(seenCache)
      .sort((a, b) => (b[1]?.lastSeenAt || 0) - (a[1]?.lastSeenAt || 0))
      .slice(0, 400);
    seenCache = Object.fromEntries(entries);
    localStorage.setItem(SEEN_KEY, JSON.stringify(seenCache));
  } catch {}
}

export function markPostSeen(postId, refreshId = 0) {
  if (!postId || typeof window === 'undefined') return;
  if (!seenCache) seenCache = loadSeenPosts();
  const id = String(postId);
  const prev = seenCache[id] || { count: 0, lastSeenAt: 0, lastRefreshId: -1 };
  const isNewRefresh = refreshId && prev.lastRefreshId !== refreshId;
  seenCache[id] = {
    count: prev.count + (isNewRefresh || Date.now() - prev.lastSeenAt > 15000 ? 1 : 0),
    lastSeenAt: Date.now(),
    lastRefreshId: refreshId || prev.lastRefreshId,
  };
  clearTimeout(seenWriteTimer);
  seenWriteTimer = setTimeout(flushSeen, 350);
}

export function clearSeenHistory() {
  seenCache = {};
  try {
    localStorage.removeItem(SEEN_KEY);
    localStorage.removeItem(META_KEY);
    window.dispatchEvent(new Event('deshbook-profile-changed'));
  } catch {}
}

export function getSeenCount() {
  return Object.keys(loadSeenPosts()).length;
}

// ---------- Feed Refresh Meta (anti-repeat rotation across refreshes) ----------
export function loadFeedMeta() {
  if (typeof window === 'undefined') return { refreshCount: 0, lastTopId: '', lastTopIds: [], lastRefreshAt: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(META_KEY) || 'null');
    if (!raw) return { refreshCount: 0, lastTopId: '', lastTopIds: [], lastRefreshAt: 0 };
    return {
      refreshCount: Number(raw.refreshCount || 0),
      lastTopId: raw.lastTopId || '',
      lastTopIds: Array.isArray(raw.lastTopIds) ? raw.lastTopIds : [],
      lastRefreshAt: Number(raw.lastRefreshAt || 0),
    };
  } catch { return { refreshCount: 0, lastTopId: '', lastTopIds: [], lastRefreshAt: 0 }; }
}

export function bumpRefreshMeta(topIds = []) {
  const prev = loadFeedMeta();
  const next = {
    refreshCount: prev.refreshCount + 1,
    lastTopId: topIds[0] || prev.lastTopId || '',
    lastTopIds: topIds.length ? topIds.slice(0, 3) : prev.lastTopIds,
    lastRefreshAt: Date.now(),
  };
  try { localStorage.setItem(META_KEY, JSON.stringify(next)); } catch {}
  return next;
}

// ---------- Activity Log (for Account Center) ----------
export function loadActivityLog() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

export function recordActivity(entry) {
  if (typeof window === 'undefined') return;
  try {
    const list = loadActivityLog();
    const next = [{ ...entry, id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ts: Date.now() }, ...list].slice(0, 120);
    localStorage.setItem(ACTIVITY_KEY, JSON.stringify(next));
  } catch {}
}

export function clearActivityLog() {
  try { localStorage.removeItem(ACTIVITY_KEY); } catch {}
}

// ---------- Topic / Profile Management (for Settings) ----------
export function getTopTopics(limit = 10) {
  const p = loadProfile();
  return Object.entries(p.topics || {})
    .filter(([, w]) => w >= 0.4)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

export function removeLearnedTopic(topic) {
  const p = loadProfile();
  if (p.topics && topic in p.topics) delete p.topics[topic];
  if (p.negatives?.topics) p.negatives.topics[topic] = (p.negatives.topics[topic] || 0) + 2;
  saveProfile(p);
  try { window.dispatchEvent(new Event('deshbook-profile-changed')); } catch {}
  return p;
}

export function resetInterestProfile() {
  const fresh = emptyProfile();
  saveProfile(fresh);
  clearSeenHistory();
  try { window.dispatchEvent(new Event('deshbook-profile-changed')); } catch {}
  return fresh;
}

const bump = (obj, key, amt) => {
  if (!obj || typeof obj !== 'object' || !key) return;
  obj[key] = Math.max(0, Math.min(100, (Number(obj[key]) || 0) + amt));
};
const bumpTopics = (target, topics, amt) => {
  if (!target || typeof target !== 'object') return;
  (topics || []).forEach((t) => bump(target, t, amt));
};

/**
 * Record one engagement event.
 * kind: dwell | reaction | comment | share | author_click | hide | session
 */
export function recordSignal(kind, payload = {}) {
  const p = normalizeProfile(loadProfile());
  const now = new Date();
  if (!Array.isArray(p.hours) || p.hours.length !== 24) p.hours = Array(24).fill(0);
  p.hours[now.getHours()] = (p.hours[now.getHours()] || 0) + (kind === 'session' ? 0.5 : 1);
  const { author, topics = [], hasImage, reactionType, ms = 0, postId = '', text = '' } = payload;

  switch (kind) {
    case 'dwell': {
      p.stats.impressions++; p.stats.dwellMs += ms;
      const mediaKey = hasImage ? 'photo' : 'text';
      if (ms < 800) {
        p.stats.skips++;
        bumpTopics(p.negatives.topics, topics, 0.35);
        if (author) bump(p.negatives.authors, author, 0.12);
      } else {
        const w = ms >= 8000 ? 2.2 : ms >= 3000 ? 1.4 : 0.5;
        bumpTopics(p.topics, topics, w);
        if (author) bump(p.authors, author, w * 0.5);
        p.media[mediaKey] = Math.min(20, (p.media[mediaKey] || 1) + w * 0.6);
      }
      if (postId && ms >= 700) markPostSeen(postId, payload.refreshId || 0);
      break;
    }
    case 'reaction': {
      p.stats.reactions++;
      const w = { love: 3, care: 3, like: 2, wow: 1.6, haha: 1.6, sad: 1.2, angry: 0.6 }[reactionType] || 2;
      bump(p.reactions, reactionType || 'like', 1);
      bumpTopics(p.topics, topics, w);
      if (author) bump(p.authors, author, w);
      if (postId) recordActivity({ type: 'reaction', reaction: reactionType || 'like', postId, author, text: text.slice(0, 80) });
      break;
    }
    case 'comment':
      p.stats.comments++;
      bumpTopics(p.topics, topics, 4);
      if (author) bump(p.authors, author, 4);
      if (postId) recordActivity({ type: 'comment', postId, author, text: text.slice(0, 100) });
      break;
    case 'share':
      p.stats.shares++;
      bumpTopics(p.topics, topics, 4.5);
      if (author) bump(p.authors, author, 3.5);
      if (postId) recordActivity({ type: 'share', postId, author, text: text.slice(0, 80) });
      break;
    case 'author_click':
      if (author) bump(p.authors, author, 2.5);
      break;
    case 'hide':
      bumpTopics(p.negatives.topics, topics, 6);
      if (author) bump(p.negatives.authors, author, 5);
      if (postId) markPostSeen(postId, payload.refreshId || 0);
      break;
    case 'interested':
      bumpTopics(p.topics, topics, 3);
      if (author) bump(p.authors, author, 2);
      break;
    case 'not_interested':
      bumpTopics(p.negatives.topics, topics, 4);
      bumpTopics(p.topics, topics, -2);
      if (author) bump(p.negatives.authors, author, 3);
      break;
    case 'session':
      break;
  }
  saveProfile(p);
  try { window.dispatchEvent(new Event('deshbook-profile-changed')); } catch {}
  return p;
}

export function signalStrength(p) {
  return (p.stats?.impressions || 0) + (p.stats?.reactions || 0) * 2 + (p.stats?.comments || 0) * 3 + (p.stats?.shares || 0) * 3;
}
