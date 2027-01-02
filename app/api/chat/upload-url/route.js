import { randomUUID } from 'node:crypto';
import { rateLimited, verifyBearer } from '@/lib/server/auth';
import { MAX_VIDEO_BYTES, presignPut, r2Configured } from '@/lib/server/r2';

export const runtime = 'nodejs';

const EXTENSIONS = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
};

// POST /api/chat/upload-url — authenticated presigned PUT for chat media
// (videos, voice/audio and documents). Ownership comes from the verified
// Firebase uid; object keys are unguessable and live under media/chat/{uid}/.
export async function POST(request) {
  if (!r2Configured()) return Response.json({ error: 'Chat media storage is not configured (R2 env vars missing)' }, { status: 503 });
  const user = await verifyBearer(request);
  if (!user) return Response.json({ error: 'Authentication required' }, { status: 401 });
  if (rateLimited(`chat-upload:${user.uid}`, 20)) return Response.json({ error: 'Too many uploads. Please wait a minute.' }, { status: 429 });

  let body = {};
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const { fileSize, mimeType } = body || {};
  const ext = EXTENSIONS[String(mimeType || '').toLowerCase()];
  if (!ext) return Response.json({ error: 'Unsupported file type for chat attachments' }, { status: 400 });
  if (!fileSize || Number(fileSize) <= 0 || Number(fileSize) > MAX_VIDEO_BYTES()) {
    return Response.json({ error: `File must be between 1 byte and ${Math.round(MAX_VIDEO_BYTES() / 1024 / 1024)}MB` }, { status: 400 });
  }

  const mediaId = randomUUID();
  const objectKey = `media/chat/${user.uid}/${mediaId}.${ext}`;
  const uploadUrl = await presignPut(objectKey, String(mimeType).toLowerCase(), 600);
  return Response.json({ mediaId, objectKey, uploadUrl, expiresIn: 600 });
}
