import { rateLimited, rtdbPut, verifyBearer } from '@/lib/server/auth';
import { MAX_DURATION_SEC, MAX_VIDEO_BYTES, headObject, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

// POST /api/reels/confirm-upload — verify the object really exists in R2
// (HeadObject), then publish metadata to RTDB under reels/{videoId}.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Video storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (rateLimited(`confirm:${user.uid}`, 10)) return Response.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { videoId, objectKey, caption, thumbnailUrl, duration, width, height, visibility, ownerUsername, ownerName, ownerAvatar } = body || {};
  if (!videoId || !objectKey) return Response.json({ error: 'videoId and objectKey are required' }, { status: 400 });

  // Ownership: the key must live in the caller's own prefix and reference this video.
  const expectedPrefix = `videos/reels/${user.uid}/`;
  if (!objectKey.startsWith(expectedPrefix) || objectKey !== `videos/reels/${user.uid}/${videoId}.mp4`) {
    return Response.json({ error: 'Object key does not belong to this user/video' }, { status: 403 });
  }
  if (duration != null && Number(duration) > MAX_DURATION_SEC) {
    return Response.json({ error: `Video must be ${MAX_DURATION_SEC} seconds or shorter` }, { status: 400 });
  }

  let head;
  try {
    head = await headObject(objectKey);
  } catch {
    return Response.json({ error: 'Uploaded object not found in storage' }, { status: 404 });
  }
  const fileSize = Number(head.ContentLength || 0);
  const mimeType = head.ContentType || 'video/mp4';
  if (!fileSize || fileSize > MAX_VIDEO_BYTES() || !mimeType.startsWith('video/mp4')) {
    return Response.json({ error: 'Uploaded object failed validation (size/type)' }, { status: 400 });
  }

  const meta = {
    videoId,
    ownerId: user.uid,
    ownerUsername: String(ownerUsername || '').slice(0, 60),
    ownerName: String(ownerName || '').slice(0, 80),
    ownerAvatar: typeof ownerAvatar === 'string' ? ownerAvatar.slice(0, 500) : '',
    objectKey,
    caption: String(caption || '').slice(0, 500),
    thumbnailUrl: typeof thumbnailUrl === 'string' ? thumbnailUrl : '',
    duration: duration != null ? Number(duration) : null,
    width: Number(width) || null,
    height: Number(height) || null,
    fileSize,
    mimeType,
    status: 'ready',
    visibility: visibility === 'private' ? 'private' : 'public',
    createdAt: Date.now(),
  };
  await rtdbPut(`reels/${videoId}`, meta);
  return Response.json({ reel: meta });
}
