import { randomUUID } from 'node:crypto';
import { rateLimited, verifyBearer } from '@/lib/server/auth';
import { MAX_DURATION_SEC, MAX_VIDEO_BYTES, presignPut, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

// POST /api/reels/upload-url — authenticated presigned PUT (10 min expiry).
// Ownership is derived from the verified Firebase uid, never from the body.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Video storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (rateLimited(`upload:${user.uid}`)) return Response.json({ error: 'Too many uploads. Please wait a minute.' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { fileSize, mimeType, duration } = body || {};
  if (mimeType !== 'video/mp4') return Response.json({ error: 'Only MP4 videos are accepted' }, { status: 400 });
  if (!fileSize || Number(fileSize) <= 0 || Number(fileSize) > MAX_VIDEO_BYTES()) {
    return Response.json({ error: `Video must be between 1 byte and ${Math.round(MAX_VIDEO_BYTES() / 1024 / 1024)}MB` }, { status: 400 });
  }
  if (duration != null && (Number(duration) < 0 || Number(duration) > MAX_DURATION_SEC)) {
    return Response.json({ error: `Video must be ${MAX_DURATION_SEC} seconds or shorter` }, { status: 400 });
  }

  const videoId = randomUUID();
  const objectKey = `videos/reels/${user.uid}/${videoId}.mp4`;
  const uploadUrl = await presignPut(objectKey, 'video/mp4', 600);
  return Response.json({ videoId, objectKey, uploadUrl, expiresIn: 600 });
}
