// Minimal promise-based IndexedDB wrapper for Merit's offline stores.
// Stores: feedPosts, messages, conversations, reels, queue.
// Every record carries ownerId so a logout/account switch can purge
// exactly one user's cached data (see clearOfflineForUser).
const DB_NAME = 'merit-offline-v1';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('feedPosts')) {
        const s = db.createObjectStore('feedPosts', { keyPath: 'id' });
        s.createIndex('byOwner', 'ownerId');
        s.createIndex('byCachedAt', 'cachedAt');
      }
      if (!db.objectStoreNames.contains('messages')) {
        const s = db.createObjectStore('messages', { keyPath: 'id' });
        s.createIndex('byConv', 'conversationId');
      }
      if (!db.objectStoreNames.contains('conversations')) {
        const s = db.createObjectStore('conversations', { keyPath: 'id' });
        s.createIndex('byOwner', 'ownerId');
      }
      if (!db.objectStoreNames.contains('reels')) {
        const s = db.createObjectStore('reels', { keyPath: 'videoId' });
        s.createIndex('byCachedAt', 'cachedAt');
      }
      if (!db.objectStoreNames.contains('queue')) {
        const s = db.createObjectStore('queue', { keyPath: 'opId' });
        s.createIndex('byStatus', 'status');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx(storeNames, mode, fn) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    result = fn(tx);
    if (result && typeof result.then === 'function') result.then((v) => { result = v; }).catch(reject);
  }));
}
function reqAsPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function getAll(store) {
  const db = await openDb();
  return reqAsPromise(db.transaction(store).objectStore(store).getAll());
}
async function putAll(store, items) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    items.forEach((item) => s.put(item));
    tx.oncomplete = () => resolve(items.length);
    tx.onerror = () => reject(tx.error);
  });
}
async function deleteByIndex(store, indexName, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const idx = tx.objectStore(store).index(indexName);
    const cursorReq = idx.openCursor(IDBKeyRange.only(key));
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (cursor) { cursor.delete(); cursor.continue(); }
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Feed (latest 30, LRU by insertion order) ----------
export async function putCachedPosts(posts, ownerId) {
  const now = Date.now();
  const records = (posts || []).slice(0, 30).map((p, i) => ({ ...p, id: String(p.id), ownerId: ownerId || '', cachedAt: now, order: i }));
  await putAll('feedPosts', records);
  // Evict anything beyond the newest 30 for this owner.
  const all = (await getAll('feedPosts')).filter((r) => r.ownerId === (ownerId || '')).sort((a, b) => b.cachedAt - a.cachedAt || a.order - b.order);
  const stale = all.slice(30).map((r) => r.id);
  if (stale.length) {
    const db = await openDb();
    const tx = db.transaction('feedPosts', 'readwrite');
    stale.forEach((id) => tx.objectStore('feedPosts').delete(id));
  }
}
export async function getCachedPosts(ownerId) {
  const all = await getAll('feedPosts').catch(() => []);
  return all
    .filter((r) => !ownerId || r.ownerId === ownerId || r.ownerId === '')
    .sort((a, b) => a.order - b.order)
    .map(({ ownerId: _o, cachedAt: _c, order: _ord, ...p }) => p);
}

// ---------- Messages (last 100 per conversation) ----------
export async function putCachedMessages(conversationId, ownerId, messages) {
  const now = Date.now();
  const records = (messages || []).slice(-100).map((m) => ({ ...m, id: String(m.id), conversationId, ownerId, cachedAt: now }));
  await putAll('messages', records);
}
export async function getCachedMessages(conversationId, ownerId) {
  const all = await getAll('messages').catch(() => []);
  return all
    .filter((m) => m.conversationId === conversationId && (!ownerId || m.ownerId === ownerId))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export async function putCachedConversations(ownerId, conversations) {
  const now = Date.now();
  await putAll('conversations', (conversations || []).slice(0, 20).map((c, i) => ({ ...c, id: `${ownerId}:${c.id || c.withUsername || i}`, ownerId, cachedAt: now })));
}
export async function getCachedConversations(ownerId) {
  const all = await getAll('conversations').catch(() => []);
  return all.filter((c) => c.ownerId === ownerId).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
}

// ---------- Reels metadata (video binaries live in Cache Storage) ----------
export async function putCachedReel(reel) {
  await putAll('reels', [{ ...reel, cachedAt: Date.now() }]);
  const all = (await getAll('reels')).sort((a, b) => b.cachedAt - a.cachedAt);
  const stale = all.slice(10).map((r) => r.videoId);
  if (stale.length) {
    const db = await openDb();
    const tx = db.transaction('reels', 'readwrite');
    stale.forEach((id) => tx.objectStore('reels').delete(id));
    try {
      const cache = await caches.open('merit-reels-v1');
      await Promise.all(stale.map((id) => cache.delete(`/reel-media/${id}`)));
    } catch {}
  }
}
export async function getCachedReels() {
  return (await getAll('reels').catch(() => [])).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

// ---------- Queue ----------
export async function enqueueAction({ type, userId, payload }) {
  const item = {
    opId: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    type, userId: userId || '', payload,
    status: 'pending', attempts: 0, lastError: '', createdAt: Date.now(),
  };
  await putAll('queue', [item]);
  return item;
}
export async function getQueueItems(status) {
  const all = await getAll('queue').catch(() => []);
  return all.filter((i) => !status || i.status === status).sort((a, b) => a.createdAt - b.createdAt);
}
export async function updateQueueItem(opId, patch) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('queue', 'readwrite');
    const store = tx.objectStore('queue');
    const getReq = store.get(opId);
    getReq.onsuccess = () => { if (getReq.result) store.put({ ...getReq.result, ...patch }); };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}
export async function deleteQueueItem(opId) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('queue', 'readwrite');
    tx.objectStore('queue').delete(opId);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Cache management / account isolation ----------
export async function getOfflineStorageInfo() {
  const counts = {};
  for (const store of ['feedPosts', 'messages', 'conversations', 'reels', 'queue']) {
    counts[store] = (await getAll(store).catch(() => [])).length;
  }
  let reelBytes = 0;
  try {
    const cache = await caches.open('merit-reels-v1');
    const keys = await cache.keys();
    for (const key of keys) {
      const res = await cache.match(key);
      const blob = await res?.blob().catch(() => null);
      reelBytes += blob?.size || 0;
    }
    counts.reelCacheEntries = keys.length;
  } catch {}
  counts.reelCacheBytes = reelBytes;
  return counts;
}
export async function clearOfflineCache(kind) {
  const db = await openDb();
  const clearStores = kind === 'all' ? ['feedPosts', 'messages', 'conversations', 'reels'] : kind === 'feed' ? ['feedPosts'] : kind === 'messages' ? ['messages', 'conversations'] : kind === 'reels' ? ['reels'] : [];
  await new Promise((resolve, reject) => {
    const tx = db.transaction(clearStores, 'readwrite');
    clearStores.forEach((s) => tx.objectStore(s).clear());
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
  if (kind === 'reels' || kind === 'all') {
    try { await caches.delete('merit-reels-v1'); } catch {}
  }
}
export async function clearOfflineForUser(ownerId) {
  if (!ownerId) return;
  await deleteByIndex('feedPosts', 'byOwner', ownerId).catch(() => {});
  await deleteByIndex('conversations', 'byOwner', ownerId).catch(() => {});
  const msgs = await getAll('messages').catch(() => []);
  const db = await openDb();
  const tx = db.transaction('messages', 'readwrite');
  msgs.filter((m) => m.ownerId === ownerId).forEach((m) => tx.objectStore('messages').delete(m.id));
  const queue = await getQueueItems().catch(() => []);
  const qtx = db.transaction('queue', 'readwrite');
  queue.filter((q) => q.userId === ownerId).forEach((q) => qtx.objectStore('queue').delete(q.opId));
}
