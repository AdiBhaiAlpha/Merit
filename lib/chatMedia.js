'use client';
import { getCurrentFirebaseUser } from '@/lib/auth';
import { getApiBase } from '@/lib/client';

async function authedChatFetch(path, body) {
  const user = await getCurrentFirebaseUser().catch(() => null);
  if (!user) throw new Error('Please sign in with email or Google to send chat media (legacy accounts cannot upload media yet).');
  const token = await user.getIdToken(true).catch(() => null);
  if (!token) throw new Error('Please sign in again to send chat media.');
  const res = await fetch(`${getApiBase()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// Request a presigned R2 PUT for a chat attachment, then upload directly.
export async function uploadChatMedia(file, { onProgress, signal } = {}) {
  const { objectKey, uploadUrl } = await authedChatFetch('/api/chat/upload-url', {
    fileSize: file.size,
    mimeType: file.type || 'application/octet-stream',
  });
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed — network error'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
  return { objectKey };
}

export async function getChatMediaUrl(objectKey) {
  const data = await authedChatFetch('/api/chat/playback-url', { objectKey });
  return data.playbackUrl;
}

export function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
