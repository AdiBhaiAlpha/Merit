// One-way, idempotent migration: Firebase RTDB (deshbook-v1/) -> Cloudflare D1.
// Usage (terminal):
//   CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/migrate-to-d1.mjs [--dry-run]
// Copies every RTDB node into merit_docs with the same collection/parent/doc_id
// mapping the /api/db proxy uses. Safe to re-run (upserts by primary key).
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || process.env.CF_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN;
const DATABASE_ID = process.env.D1_DATABASE_ID || '983190a9-c8eb-4024-bce6-903f0809dad5';
const RTDB = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');
const DRY = process.argv.includes('--dry-run');

if (!DRY && (!ACCOUNT_ID || !TOKEN)) {
  console.error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or pass --dry-run).');
  process.exit(1);
}

async function d1(sql, params) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(params ? { sql, params } : { sql }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(JSON.stringify(json.errors));
  return json.result?.[0]?.results || [];
}

const createdOf = (d) => (d && typeof d === 'object' ? (d.createdAt || d.ts || d.lastAt || 0) : 0);
const rows = [];
function add(collection, parent, docId, data) {
  rows.push([collection, parent, String(docId), JSON.stringify(data ?? null), createdOf(data) || Date.now()]);
}
function walkMap(collection, parent, node) {
  if (!node || typeof node !== 'object') return;
  for (const [id, v] of Object.entries(node)) add(collection, parent, id, v);
}

const root = await (await fetch(`${RTDB}/deshbook-v1.json`)).json();
for (const [coll, node] of Object.entries(root || {})) {
  if (coll === 'presence' || coll === 'conversations' || coll === 'notifications' ||
      coll === 'friendRequests' || coll === 'messages' || coll === 'comments' ||
      coll === 'recommendations' || coll === 'typing') {
    if (!node || typeof node !== 'object') continue;
    for (const [parent, sub] of Object.entries(node)) {
      if (coll === 'presence') { add(coll, '', parent, sub); continue; }
      if (coll === 'recommendations') {
        for (const [kind, v] of Object.entries(sub || {})) {
          if (kind === 'dismissals') {
            for (const [dk, dv] of Object.entries(v || {}))
              for (const [did, dts] of Object.entries(dv || {})) add(coll, `${parent}/dismissals/${dk}`, did, dts);
          } else add(coll, parent, kind, v);
        }
        continue;
      }
      if (coll === 'typing') { for (const [u, ts] of Object.entries(sub || {})) add(coll, parent, u, ts); continue; }
      walkMap(coll, parent, sub);
    }
  } else {
    walkMap(coll, '', node);
  }
}

console.log(`Documents to migrate: ${rows.length}`);
if (DRY) { console.log('Dry run — nothing written.'); process.exit(0); }

const SQL = `INSERT INTO merit_docs (collection, parent, doc_id, data, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?)
ON CONFLICT(collection, parent, doc_id)
DO UPDATE SET data = excluded.data, created_at = excluded.created_at, updated_at = excluded.updated_at`;
for (let i = 0; i < rows.length; i += 50) {
  const batch = rows.slice(i, i + 50).map((r) => ({ sql: SQL, params: [...r, Date.now()] }));
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ batch }),
  });
  const json = await res.json();
  if (!json.success) throw new Error(JSON.stringify(json.errors));
}
const counts = await d1('SELECT collection, COUNT(*) AS n FROM merit_docs GROUP BY collection ORDER BY collection');
console.log('D1 counts:', counts);
console.log('Migration complete.');
