import { rateLimited, verifyBearer } from '@/lib/server/auth';
import { presignGet, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

const CHAT_KEY = /^media\/chat\/[\w-]+\/[\w.-]+$/;

// POST /api/chat/playback-url — authenticated, short-lived signed GET URL for
// a chat media object. Keys are unguessable UUIDs; the URL expires quickly.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Chat media storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (rateLimited(`chat-playback:${user.uid}`, 120)) return Response.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { objectKey } = body || {};
  if (!objectKey || !CHAT_KEY.test(String(objectKey)) || String(objectKey).includes('..')) {
    return Response.json({ error: 'Invalid media key' }, { status: 400 });
  }
  const playbackUrl = await presignGet(String(objectKey), 45 * 60);
  return Response.json({ playbackUrl, expiresIn: 45 * 60 });
}
