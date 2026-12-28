import { rateLimited, rtdbGet, verifyBearer } from '@/lib/server/auth';
import { presignGet, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

// POST /api/reels/playback-url — authenticated, short-lived signed GET URL.
// Private reels are playable only by their owner.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Video storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (rateLimited(`playback:${user.uid}`, 60)) return Response.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { videoId } = body || {};
  if (!videoId || !/^[\w-]+$/.test(String(videoId))) return Response.json({ error: 'videoId is required' }, { status: 400 });

  const reel = await rtdbGet(`reels/${videoId}`).catch(() => null);
  if (!reel) return Response.json({ error: 'Reel not found' }, { status: 404 });
  if (reel.status !== 'ready') return Response.json({ error: 'Reel is not ready' }, { status: 409 });
  if (reel.visibility === 'private' && reel.ownerId !== user.uid) {
    return Response.json({ error: 'This reel is private' }, { status: 403 });
  }
  const playbackUrl = await presignGet(reel.objectKey, 45 * 60);
  return Response.json({ playbackUrl, expiresIn: 45 * 60, thumbnailUrl: reel.thumbnailUrl || '' });
}
