// Cloudflare D1 proxy — server-side replacement for Firebase RTDB REST.
// Maps the RTDB-style paths used by lib/db.js onto the `merit_docs` table:
//   collection | parent (middle segments) | doc_id (last segment)
// Requires (Vercel env): CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (D1 edit),
// D1_DATABASE_ID. Without them this route returns 501 and lib/db.js falls
// back to Firebase RTDB, so production never breaks during the migration.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID || '';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
const DATABASE_ID = process.env.D1_DATABASE_ID || '983190a9-c8eb-4024-bce6-903f0809dad5';

const COLLECTIONS = new Set([
  'users', 'posts', 'listings', 'reels', 'comments', 'messages', 'notifications',
  'conversations', 'friendRequests', 'recommendations', 'presence', 'typing',
  'reports', 'logs', 'signals',
]);

function configured() { return Boolean(ACCOUNT_ID && API_TOKEN); }
function unavailable() {
  return Response.json({ error: 'D1_NOT_CONFIGURED' }, { status: 501 });
}

async function d1(sql, params = []) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`,
    {
      method: 'POST',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql, params }),
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new Error(`D1 ${res.status}: ${json.errors?.[0]?.message || res.statusText}`);
  }
  return ((json.result || [])[0]?.results) || [];
}

const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const createdOf = (d) => (d && typeof d === 'object' ? (d.createdAt || d.ts || d.lastAt || 0) : 0);
const newId = () => `d1${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function upsert(collection, parent, docId, data) {
  const now = Date.now();
  const payload = JSON.stringify(data ?? null);
  await d1(
    `INSERT INTO merit_docs (collection, parent, doc_id, data, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(collection, parent, doc_id)
     DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
    [collection, parent, docId, payload, createdOf(data) || now, now],
  );
}

async function rows(collection, parent) {
  return d1(
    'SELECT doc_id, data FROM merit_docs WHERE collection = ? AND parent = ? ORDER BY created_at DESC, doc_id DESC LIMIT 500',
    [collection, parent],
  );
}

async function single(collection, parent, docId) {
  const r = await d1(
    'SELECT data FROM merit_docs WHERE collection = ? AND parent = ? AND doc_id = ? LIMIT 1',
    [collection, parent, docId],
  );
  return r.length ? parse(r[0].data) : null;
}

const toMap = (r) => Object.fromEntries(r.map((x) => [x.doc_id, parse(x.data)]));

async function handleGet(seg) {
  const [collection, second, third] = seg;
  if (seg.length === 1) {
    if (collection === 'friendRequests') {
      const r = await d1('SELECT parent, doc_id, data FROM merit_docs WHERE collection = ? LIMIT 1000', [collection]);
      const out = {};
      for (const x of r) (out[x.parent] ||= {})[x.doc_id] = parse(x.data);
      return out;
    }
    return toMap(await rows(collection, ''));
  }
  if (seg.length === 2) {
    if (collection === 'presence') return single(collection, '', second);
    if (collection === 'recommendations') {
      const snaps = toMap(await rows(collection, second));
      const dis = await d1(
        'SELECT parent, doc_id, data FROM merit_docs WHERE collection = ? AND parent LIKE ? LIMIT 500',
        [collection, `${second}/dismissals/%`],
      );
      // stored parent is `${uid}/dismissals/${kind}`, doc_id is the dismissed id
      const dismissals = {};
      for (const x of dis) {
        const kind = x.parent.split('/')[2];
        (dismissals[kind] ||= {})[x.doc_id] = parse(x.data);
      }
      if (Object.keys(dismissals).length) snaps.dismissals = dismissals;
      return snaps;
    }
    return toMap(await rows(collection, second));
  }
  if (seg.length === 3 && collection === 'recommendations' && third === 'dismissals') {
    const dis = await d1(
      'SELECT parent, doc_id, data FROM merit_docs WHERE collection = ? AND parent LIKE ? LIMIT 500',
      [collection, `${second}/dismissals/%`],
    );
    const out = {};
    for (const x of dis) {
      const kind = x.parent.split('/')[2];
      (out[kind] ||= {})[x.doc_id] = parse(x.data);
    }
    return out;
  }
  // depth >= 3: single document, parent = everything between collection and last
  const docId = seg[seg.length - 1];
  const parent = seg.slice(1, -1).join('/');
  return single(collection, parent, docId);
}

export async function GET(request, { params }) {
  if (!configured()) return unavailable();
  const seg = (await params).path.map(decodeURIComponent);
  if (!COLLECTIONS.has(seg[0])) return Response.json({ error: 'UNKNOWN_COLLECTION' }, { status: 400 });
  try {
    return Response.json(await handleGet(seg));
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 502 });
  }
}

export async function POST(request, { params }) {
  if (!configured()) return unavailable();
  const seg = (await params).path.map(decodeURIComponent);
  if (!COLLECTIONS.has(seg[0])) return Response.json({ error: 'UNKNOWN_COLLECTION' }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parent = seg.slice(1).join('/');
  const id = newId();
  try {
    await upsert(seg[0], parent, id, body);
    return Response.json({ name: id });
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 502 });
  }
}

async function docRef(seg) {
  return { collection: seg[0], parent: seg.slice(1, -1).join('/'), docId: seg[seg.length - 1] };
}

export async function PUT(request, { params }) {
  if (!configured()) return unavailable();
  const seg = (await params).path.map(decodeURIComponent);
  if (!COLLECTIONS.has(seg[0]) || seg.length < 2) return Response.json({ error: 'BAD_PATH' }, { status: 400 });
  const body = await request.json().catch(() => null);
  const { collection, parent, docId } = await docRef(seg);
  try {
    await upsert(collection, parent, docId, body);
    return Response.json(body);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 502 });
  }
}

export async function PATCH(request, { params }) {
  if (!configured()) return unavailable();
  const seg = (await params).path.map(decodeURIComponent);
  if (!COLLECTIONS.has(seg[0]) || seg.length < 2) return Response.json({ error: 'BAD_PATH' }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const { collection, parent, docId } = await docRef(seg);
  try {
    const existing = (await single(collection, parent, docId)) || {};
    const merged = { ...existing, ...body };
    await upsert(collection, parent, docId, merged);
    return Response.json(merged);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 502 });
  }
}

export async function DELETE(request, { params }) {
  if (!configured()) return unavailable();
  const seg = (await params).path.map(decodeURIComponent);
  if (!COLLECTIONS.has(seg[0]) || seg.length < 2) return Response.json({ error: 'BAD_PATH' }, { status: 400 });
  const { collection, parent, docId } = await docRef(seg);
  try {
    await d1('DELETE FROM merit_docs WHERE collection = ? AND parent = ? AND doc_id = ?', [collection, parent, docId]);
    return Response.json(null);
  } catch (e) {
    return Response.json({ error: String(e.message || e) }, { status: 502 });
  }
}
