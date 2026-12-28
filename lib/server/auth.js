// Server-side Firebase Auth verification via Google tokeninfo (no Admin SDK
// needed, no extra secrets). Returns the verified uid (`sub`) or null.
// Legacy RTDB-password sessions (no Firebase user) have no ID token and are
// rejected — video upload/playback requires a Firebase-authenticated user.
const cache = new Map();
export async function verifyBearer(request) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  const hit = cache.get(token);
  if (hit && hit.exp > Date.now()) return hit;
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
    if (!res.ok) return null;
    const claims = await res.json();
    if (!claims?.sub) return null;
    const user = { uid: claims.sub, email: claims.email || '' };
    cache.set(token, { ...user, exp: Date.now() + 4 * 60 * 1000 });
    return user;
  } catch {
    return null;
  }
}

// Best-effort in-memory rate limit (per serverless instance).
const buckets = new Map();
export function rateLimited(key, limit = 6, windowMs = 60000) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  buckets.set(key, hits);
  return hits.length > limit;
}

export function rtdbUrl(path) {
  const base = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');
  return `${base}/${path}.json`;
}
export async function rtdbGet(path) {
  const res = await fetch(rtdbUrl(path), { cache: 'no-store' });
  if (!res.ok) throw new Error(`RTDB GET ${path} failed (${res.status})`);
  return res.json();
}
export async function rtdbPut(path, body) {
  const res = await fetch(rtdbUrl(path), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`RTDB PUT ${path} failed (${res.status})`);
  return res.json().catch(() => null);
}
export async function rtdbDelete(path) {
  const res = await fetch(rtdbUrl(path), { method: 'DELETE' });
  if (!res.ok) throw new Error(`RTDB DELETE ${path} failed (${res.status})`);
}
