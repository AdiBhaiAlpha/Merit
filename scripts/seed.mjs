// Seed Firebase RTDB (deshbook-v1 node) with demo users + posts.
// Usage:  npm run seed   (reads NEXT_PUBLIC_FIREBASE_DATABASE_URL from .env.local if present)
import { readFileSync, existsSync } from 'node:fs';

let DB_URL = 'https://shipu-ai-default-rtdb.firebaseio.com';
if (existsSync('.env.local')) {
  const m = readFileSync('.env.local', 'utf8').match(/^NEXT_PUBLIC_FIREBASE_DATABASE_URL=(.+)$/m);
  if (m) DB_URL = m[1].trim();
}
const PREFIX = 'deshbook-v1';

async function req(path, options = {}) {
  const res = await fetch(`${DB_URL}/${PREFIX}/${path}.json`, {
    method: options.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) throw new Error(`${options.method || 'GET'} ${path} -> ${res.status} ${await res.text()}`);
  return res.json();
}

const { SEED_POSTS } = await import('../lib/seed.js').catch(() => ({}));

async function main() {
  const existingPosts = await req('posts');
  const existingUsers = await req('users');
  if (existingPosts && Object.keys(existingPosts).length > 3) {
    console.log('Posts already seeded, skipping.');
  } else {
    for (const p of SEED_POSTS) {
      const { id, ...post } = p;
      const res = await req('posts', { method: 'POST', body: post });
      console.log('post', id, '->', res.name);
    }
  }
  console.log('Seed done (posts only; no mock users):', DB_URL);
}

main().catch((e) => { console.error(e); process.exit(1); });
