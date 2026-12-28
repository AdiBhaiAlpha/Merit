// RTDB mirror for the interest profile (deshbook-v1/signals/{username}).
// Kept in its own module so lib/signals.js stays free of fetch plumbing.
const DB_URL = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');

export async function rtdbPatchProfile(username, profile) {
  const res = await fetch(`${DB_URL}/deshbook-v1/signals/${encodeURIComponent(username)}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(`signals patch ${res.status}`);
}

export async function rtdbGetProfile(username) {
  const res = await fetch(`${DB_URL}/deshbook-v1/signals/${encodeURIComponent(username)}.json`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}
