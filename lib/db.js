// Database layer: Cloudflare D1 (SQL) via the /api/db server proxy first,
// with Firebase Realtime Database REST as automatic fallback. All Merit data
// lived under the `deshbook-v1/` RTDB node; the D1 proxy stores the same
// shapes in the `merit_docs` table (collection / parent / doc_id / JSON data)
// with indexed created_at ordering, so list reads are single fast SQL queries
// instead of full-node downloads. Every function fails soft (null / []) so
// the UI falls back to seed data + localStorage when the network blocks access.

import { isNativeApp } from './platform/bridge';

const DB_URL = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');
const PREFIX = 'deshbook-v1';

const LOCAL_COMMENTS_KEY = 'deshbook-local-comments';
const LOCAL_REACTIONS_KEY = 'deshbook-local-reactions';
const LOCAL_SHARES_KEY = 'deshbook-local-shares';
const LOCAL_POSTS_KEY = 'deshbook-local-posts';

function readJson(key, fallback) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    return raw ?? fallback;
  } catch { return fallback; }
}
function writeJson(key, value) {
  if (typeof window === 'undefined') return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function getLocalComments(postId) {
  const map = readJson(LOCAL_COMMENTS_KEY, {});
  return Array.isArray(map[String(postId)]) ? map[String(postId)] : [];
}
export function saveLocalComments(postId, list) {
  const map = readJson(LOCAL_COMMENTS_KEY, {});
  map[String(postId)] = list;
  writeJson(LOCAL_COMMENTS_KEY, map);
}
export function getLocalReactions(postId) {
  const map = readJson(LOCAL_REACTIONS_KEY, {});
  return map[String(postId)] || null;
}
export function saveLocalReactions(postId, reactions) {
  const map = readJson(LOCAL_REACTIONS_KEY, {});
  map[String(postId)] = reactions;
  writeJson(LOCAL_REACTIONS_KEY, map);
}
export function getLocalShares(postId) {
  const map = readJson(LOCAL_SHARES_KEY, {});
  return typeof map[String(postId)] === 'number' ? map[String(postId)] : null;
}
export function saveLocalShares(postId, count) {
  const map = readJson(LOCAL_SHARES_KEY, {});
  map[String(postId)] = count;
  writeJson(LOCAL_SHARES_KEY, map);
}
export function getLocalPosts() {
  const list = readJson(LOCAL_POSTS_KEY, []);
  return Array.isArray(list) ? list : [];
}
export function saveLocalPost(post) {
  const list = getLocalPosts().filter((p) => String(p.id) !== String(post.id));
  writeJson(LOCAL_POSTS_KEY, [post, ...list].slice(0, 50));
  return post;
}
export function removeLocalPost(id) {
  const list = getLocalPosts().filter((p) => String(p.id) !== String(id));
  writeJson(LOCAL_POSTS_KEY, list);
}

async function rtdbFirebase(path, { method = 'GET', body, keepalive = false } = {}) {
  const res = await fetch(`${DB_URL}/${PREFIX}/${path}.json`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    keepalive,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`RTDB ${method} ${path} -> ${res.status}${errText ? ` (${errText.slice(0, 120)})` : ''}`);
  }
  return res.json();
}

// Cloudflare D1 via the server proxy (/api/db/...). Inside the bundled
// Android APK there is no local API, so requests go to the production site.
// Any failure (501 D1_NOT_CONFIGURED before Vercel env vars are set, network,
// 5xx) transparently falls back to Firebase RTDB — production never breaks.
let _d1Down = false;
async function rtdb(path, { method = 'GET', body, keepalive = false } = {}) {
  if (!_d1Down) {
    try {
      const base = isNativeApp()
        ? (process.env.NEXT_PUBLIC_SITE_URL || 'https://merit.asf.run').replace(/\/$/, '')
        : '';
      const res = await fetch(`${base}/api/db/${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        keepalive,
      });
      if (res.status === 501) { _d1Down = true; }
      else if (!res.ok) throw new Error(`D1 proxy ${method} ${path} -> ${res.status}`);
      else return res.json();
    } catch (e) {
      _d1Down = true;
      if (typeof console !== 'undefined') console.warn('[db] D1 proxy unavailable, using Firebase RTDB fallback:', e?.message || e);
    }
  }
  return rtdbFirebase(path, { method, body, keepalive });
}

const values = (data) =>
  !data ? [] : Object.entries(data).map(([id, v]) => ({ id, ...v }));

function hydrateLocalOverrides(posts) {
  if (typeof window === 'undefined') return posts;
  return (posts || []).map((p) => {
    const isSeed = String(p.id).startsWith('seed-') || String(p.id).startsWith('local-');
    if (!isSeed) return p;
    const localR = getLocalReactions(p.id);
    const localS = getLocalShares(p.id);
    const localC = getLocalComments(p.id);
    const mergedComments = localC.length
      ? (() => {
          const seen = new Set();
          return [...(p.comments || []), ...localC].filter((c) => {
            const k = c.id || `${c.username}:${c.createdAt}:${c.text}`;
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          }).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        })()
      : (p.comments || []);
    return {
      ...p,
      reactions: localR ?? p.reactions ?? {},
      shares: localS ?? p.shares ?? 0,
      comments: mergedComments,
      commentsCount: Math.max(p.commentsCount || 0, mergedComments.length),
    };
  });
}

// ---------- Navigation data cache (short TTL, invalidated on mutation) ----------
const _cache = new Map();
const CACHE_TTL = 30000;
function cacheGet(key) {
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL) return hit.value;
  return undefined;
}
function cacheSet(key, value) { _cache.set(key, { ts: Date.now(), value }); }
export function invalidateCache(keys) { for (const k of keys) _cache.delete(k); }

// ---------- Posts ----------
export async function getPosts() {
  const cached = cacheGet('posts');
  if (cached !== undefined) return cached;
  const result = await fetchPostsUncached();
  cacheSet('posts', result);
  return result;
}

async function fetchPostsUncached() {
  try {
    const remote = values(await rtdb('posts'));
    const local = getLocalPosts();
    const byId = new Map();
    [...local, ...remote].forEach((p) => { if (p?.id) byId.set(String(p.id), p); });
    const merged = [...byId.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return merged.length ? hydrateLocalOverrides(merged) : null;
  } catch {
    const local = getLocalPosts();
    return local.length ? hydrateLocalOverrides(local) : null;
  }
}

export async function getPostById(id) {
  if (!id) return null;
  const sid = String(id);
  if (!sid.startsWith('seed-') && !sid.startsWith('local-')) {
    try {
      const data = await rtdb(`posts/${sid}`);
      if (data) return { id: sid, ...data };
    } catch {}
  }
  const local = getLocalPosts().find((p) => String(p.id) === sid);
  return local ? hydrateLocalOverrides([local])[0] : null;
}

export async function createPost(post) {
  invalidateCache(['posts']);
  const res = await rtdb('posts', { method: 'POST', body: post });
  return { id: res.name, ...post };
}

export async function patchPost(id, patch) {
  const sid = String(id || '');
  if (!sid) return null;
  invalidateCache(['posts']);
  if (sid.startsWith('seed-') || sid.startsWith('local-')) {
    if (patch.reactions !== undefined) saveLocalReactions(sid, patch.reactions);
    if (patch.shares !== undefined) saveLocalShares(sid, patch.shares);
    return patch;
  }
  try { return await rtdb(`posts/${sid}`, { method: 'PATCH', body: patch }); }
  catch { return null; }
}

// ---------- Marketplace Listings ----------
export async function getListings() {
  const cached = cacheGet('listings');
  if (cached !== undefined) return cached;
  let result = [];
  try { result = values(await rtdb('listings')); } catch { result = []; }
  result.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  cacheSet('listings', result);
  return result;
}
export async function createListing(listing) {
  invalidateCache(['listings']);
  const res = await rtdb('listings', { method: 'POST', body: listing });
  return { id: res.name, ...listing };
}
export async function patchListing(id, patch) {
  invalidateCache(['listings']);
  try { return await rtdb(`listings/${id}`, { method: 'PATCH', body: patch }); } catch { return null; }
}
export async function deleteListing(id) {
  invalidateCache(['listings']);
  try { await rtdb(`listings/${id}`, { method: 'DELETE' }); return true; } catch { return false; }
}

// ---------- Reels (video metadata only; binaries live in R2) ----------
export async function getReels() {
  const cached = cacheGet('reels');
  if (cached !== undefined) return cached;
  let result = [];
  try { result = values(await rtdb('reels')); } catch { result = []; }
  result = (result || []).filter((r) => r?.status === 'ready').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  cacheSet('reels', result);
  return result;
}

// ---------- Recommendation Snapshots (persistent, per-user) ----------
export async function getRecSnapshot(uid, kind) {
  try { return (await rtdb(`recommendations/${uid}/${kind}`)) || null; } catch { return null; }
}
export async function saveRecSnapshot(uid, kind, data) {
  invalidateCache(['recs']);
  try { await rtdb(`recommendations/${uid}/${kind}`, { method: 'PUT', body: data }); return true; } catch { return false; }
}
export async function getRecDismissals(uid) {
  try { return (await rtdb(`recommendations/${uid}/dismissals`)) || {}; } catch { return {}; }
}
export async function dismissRec(uid, kind, id) {
  try { await rtdb(`recommendations/${uid}/dismissals/${kind}/${id}`, { method: 'PUT', body: Date.now() }); } catch {}
}
export async function getAllFriendRequests() {
  try { return (await rtdb('friendRequests')) || {}; } catch { return {}; }
}

// ---------- Friend Requests (separate from Follow) ----------
export async function sendFriendRequest(targetId, from) {
  await rtdb(`friendRequests/${targetId}/${from.username}`, { method: 'PUT', body: { name: from.name || from.username, ts: Date.now() } });
}
export async function deleteFriendRequest(targetId, fromUsername) {
  await rtdb(`friendRequests/${targetId}/${fromUsername}`, { method: 'DELETE' });
}
export async function getFriendRequests(uid) {
  try { return (await rtdb(`friendRequests/${uid}`)) || {}; } catch { return {}; }
}

// ---------- Comments ----------
export async function getComments(postId) {
  const sid = String(postId || '');
  if (!sid) return [];
  const local = getLocalComments(sid);
  if (sid.startsWith('seed-') || sid.startsWith('local-')) {
    return [...local].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
  try {
    const remote = values(await rtdb(`comments/${sid}`));
    const seen = new Set();
    return [...remote, ...local]
      .filter((c) => {
        const k = c.id || `${c.username}:${c.createdAt}:${c.text}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  } catch {
    return [...local].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
}

export async function addComment(postId, comment) {
  const sid = String(postId || '');
  if (!sid) throw new Error('Invalid post ID');
  if (sid.startsWith('seed-') || sid.startsWith('local-')) {
    const saved = { id: `local-c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...comment };
    saveLocalComments(sid, [...getLocalComments(sid), saved]);
    return saved;
  }
  const res = await rtdb(`comments/${sid}`, { method: 'POST', body: comment });
  return { id: res.name, ...comment };
}

export async function patchComment(postId, commentId, patch) {
  const sid = String(postId || '');
  const cid = String(commentId || '');
  if (!sid || !cid) return null;
  if (sid.startsWith('seed-') || sid.startsWith('local-') || cid.startsWith('local-c-')) {
    const next = getLocalComments(sid).map((c) => (String(c.id) === cid ? { ...c, ...patch } : c));
    saveLocalComments(sid, next);
    return patch;
  }
  try { return await rtdb(`comments/${sid}/${cid}`, { method: 'PATCH', body: patch }); }
  catch { return null; }
}

export async function deleteComment(postId, commentId) {
  const sid = String(postId || '');
  const cid = String(commentId || '');
  if (!sid || !cid) return false;
  if (sid.startsWith('seed-') || sid.startsWith('local-') || cid.startsWith('local-c-')) {
    const next = getLocalComments(sid).filter((c) => String(c.id) !== cid);
    saveLocalComments(sid, next);
    return true;
  }
  try { await rtdb(`comments/${sid}/${cid}`, { method: 'DELETE' }); return true; }
  catch { return false; }
}

// ---------- Users ----------
export async function getUsers() {
  const cached = cacheGet('users');
  if (cached !== undefined) return cached;
  let result;
  try { result = values(await rtdb('users')); }
  catch { result = []; }
  cacheSet('users', result);
  return result;
}

export async function createUser(user) {
  invalidateCache(['users']);
  const res = await rtdb('users', { method: 'POST', body: user });
  return { id: res.name, ...user };
}

export async function patchUser(id, patch, { throwOnError = false } = {}) {
  invalidateCache(['users']);
  if (!id || String(id).startsWith('seed-')) {
    if (throwOnError) throw new Error('Cannot update a demo profile.');
    return null;
  }
  try {
    return await rtdb(`users/${id}`, { method: 'PATCH', body: patch });
  } catch (err) {
    if (throwOnError) throw err;
    return null;
  }
}

export async function deleteUser(id) {
  if (!id || String(id).startsWith('seed-')) return false;
  try { await rtdb(`users/${id}`, { method: 'DELETE' }); return true; }
  catch { return false; }
}

// ---------- Messages ----------
export async function getMessages(conversationId) {
  try { return values(await rtdb(`messages/${conversationId}`)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); }
  catch { return []; }
}

export async function sendMessage(conversationId, message) {
  const res = await rtdb(`messages/${conversationId}`, { method: 'POST', body: message });
  return { id: res.name, ...message };
}

export async function patchMessage(conversationId, messageId, patch) {
  const mid = String(messageId || '');
  if (!conversationId || !mid || mid.startsWith('temp-')) return null;
  invalidateCache(['posts']);
  try { return await rtdb(`messages/${conversationId}/${mid}`, { method: 'PATCH', body: patch }); }
  catch { return null; }
}

export async function deleteMessage(conversationId, messageId) {
  const mid = String(messageId || '');
  if (!conversationId || !mid || mid.startsWith('temp-')) return false;
  try { await rtdb(`messages/${conversationId}/${mid}`, { method: 'DELETE' }); return true; }
  catch { return false; }
}

export async function createReport(report) {
  try {
    const res = await rtdb('reports', { method: 'POST', body: { ...report, createdAt: Date.now() } });
    return { id: res?.name || null, ...report };
  } catch { return null; }
}

// ---------- Notifications ----------
export async function getNotifications(userKey) {
  try { return values(await rtdb(`notifications/${userKey}`)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); }
  catch { return []; }
}

export async function pushNotification(userKey, note) {
  if (!userKey || String(userKey).startsWith('seed-')) return null;
  try {
    const res = await rtdb(`notifications/${userKey}`, { method: 'POST', body: note });
    return { id: res.name, ...note };
  } catch { return null; }
}

// ---------- Conversations (index per user) ----------
export function conversationId(a, b) {
  const clean = (s) => String(s || '').replace(/[^a-zA-Z0-9_-]/g, '_');
  return [clean(a), clean(b)].sort().join('--');
}

export async function getConversations(username) {
  const data = await rtdb(`conversations/${username}`).catch(() => null);
  return values(data).sort((x, y) => (y.lastAt || 0) - (x.lastAt || 0));
}

export async function getConversation(username, convId) {
  try { return await rtdb(`conversations/${username}/${convId}`); }
  catch { return null; }
}

export async function patchConversation(username, convId, patch) {
  try { return await rtdb(`conversations/${username}/${convId}`, { method: 'PATCH', body: patch }); }
  catch { return null; }
}

// ---------- Typing presence ----------
export async function setTyping(convId, username, ts) {
  try {
    if (ts) await rtdb(`typing/${convId}/${username}`, { method: 'PUT', body: ts });
    else await rtdb(`typing/${convId}/${username}`, { method: 'DELETE' });
  } catch {}
}

export async function getTyping(convId, username) {
  try { return (await rtdb(`typing/${convId}/${username}`)) || 0; }
  catch { return 0; }
}

export async function patchNotification(userKey, id, patch) {
  if (!userKey || !id || String(id).startsWith('seed-')) return null;
  try { return await rtdb(`notifications/${userKey}/${id}`, { method: 'PATCH', body: patch }); }
  catch { return null; }
}

// ---------- Logs ----------
export async function recordLog(entry) {
  try { await rtdb('logs', { method: 'POST', body: { ...entry, ts: Date.now() } }); }
  catch {}
}

export async function getLogs(limit = 150) {
  try {
    return values(await rtdb('logs'))
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .slice(0, limit);
  } catch { return []; }
}

// ---------- Presence ----------
export async function patchPresence(username, patch, opts = {}) {
  if (!username) return null;
  try { return await rtdb(`presence/${username}`, { method: 'PATCH', body: patch, keepalive: !!opts.keepalive }); }
  catch { return null; }
}

export async function getPresence(username) {
  if (!username) return null;
  try { return await rtdb(`presence/${username}`); }
  catch { return null; }
}

export async function deletePost(id) {
  const sid = String(id || '');
  if (!sid || sid.startsWith('seed-')) return false;
  if (sid.startsWith('local-')) { removeLocalPost(sid); return true; }
  try { await rtdb(`posts/${sid}`, { method: 'DELETE' }); return true; }
  catch { return false; }
}
