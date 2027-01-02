// Interest-profile mirror (signals/{username}) on Cloudflare D1 via the
// /api/db proxy — same transport as lib/db.js. No Firebase RTDB access.
import { isNativeApp } from './platform/bridge';

function apiBase() {
  return isNativeApp()
    ? (process.env.NEXT_PUBLIC_SITE_URL || 'https://merit.asf.run').replace(/\/$/, '')
    : '';
}

export async function rtdbPatchProfile(username, profile) {
  const res = await fetch(`${apiBase()}/api/db/signals/${encodeURIComponent(username)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (!res.ok) throw new Error(`signals patch ${res.status}`);
}

export async function rtdbGetProfile(username) {
  try {
    const res = await fetch(`${apiBase()}/api/db/signals/${encodeURIComponent(username)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  } catch { return null; }
}
