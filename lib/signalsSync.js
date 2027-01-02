// Interest-profile mirror (signals/{username}). Uses the Cloudflare D1 proxy
// (/api/db) first and falls back to Firebase RTDB, matching lib/db.js.
import { isNativeApp } from './platform/bridge';

const DB_URL = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');

function apiBase() {
  return isNativeApp()
    ? (process.env.NEXT_PUBLIC_SITE_URL || 'https://merit.asf.run').replace(/\/$/, '')
    : '';
}

export async function rtdbPatchProfile(username, profile) {
  try {
    const res = await fetch(`${apiBase()}/api/db/signals/${encodeURIComponent(username)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    });
    if (res.ok) return;
    if (res.status !== 501) throw new Error(`signals patch ${res.status}`);
  } catch { /* fall through to Firebase mirror */ }
  const res = await fetch(`${DB_URL}/deshbook-v1/signals/${encodeURIComponent(username)}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(`signals patch ${res.status}`);
}

export async function rtdbGetProfile(username) {
  try {
    const res = await fetch(`${apiBase()}/api/db/signals/${encodeURIComponent(username)}`, { cache: 'no-store' });
    if (res.ok) return res.json();
  } catch { /* fall through to Firebase mirror */ }
  const res = await fetch(`${DB_URL}/deshbook-v1/signals/${encodeURIComponent(username)}.json`, { cache: 'no-store' });
  if (!res.ok) return null;
  return res.json();
}
