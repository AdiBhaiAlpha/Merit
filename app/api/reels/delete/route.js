import { rtdbDelete, rtdbGet, verifyBearer } from '@/lib/server/auth';
import { deleteObject, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

// POST /api/reels/delete — owner-only. Deletes the R2 object first, then the
// RTDB metadata. Metadata deletion is attempted even if storage delete fails
// partially; the caller gets a clear status either way.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Video storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { videoId } = body || {};
  if (!videoId || !/^[\w-]+$/.test(String(videoId))) return Response.json({ error: 'videoId is required' }, { status: 400 });

  const reel = await rtdbGet(`reels/${videoId}`).catch(() => null);
  if (!reel) return Response.json({ error: 'Reel not found' }, { status: 404 });
  if (reel.ownerId !== user.uid) return Response.json({ error: 'Only the owner can delete this reel' }, { status: 403 });

  let storageDeleted = true;
  try { await deleteObject(reel.objectKey); } catch { storageDeleted = false; }
  await rtdbDelete(`reels/${videoId}`).catch(() => {});
  return Response.json({ ok: true, storageDeleted });
}
