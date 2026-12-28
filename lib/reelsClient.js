'use client';
import { auth } from '@/lib/auth';
import { getApiBase } from '@/lib/client';

export const MAX_DURATION = 30;
export const MAX_BYTES = 60 * 1024 * 1024;

export async function getIdToken() {
  const user = auth?.currentUser;
  if (!user) return null;
  try { return await user.getIdToken(true); } catch { return null; }
}

async function authedFetch(path, body) {
  const token = await getIdToken();
  if (!token) throw new Error('Please sign in with email or Google to upload reels (legacy accounts cannot upload video yet).');
  const res = await fetch(`${getApiBase()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const requestUploadUrl = (meta) => authedFetch('/api/reels/upload-url', meta);
export const confirmUpload = (meta) => authedFetch('/api/reels/confirm-upload', meta);
export const requestPlaybackUrl = (videoId) => authedFetch('/api/reels/playback-url', { videoId });
export const deleteReel = (videoId) => authedFetch('/api/reels/delete', { videoId });

// Direct-to-R2 PUT with progress + cancellation (never proxied via Next.js).
export function uploadToR2(url, file, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', 'video/mp4');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error('Upload failed — network error'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

// Probe duration/dimensions from a local video element (no upload yet).
export function probeVideo(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.onloadedmetadata = () => {
      const meta = { duration: video.duration || 0, width: video.videoWidth || 0, height: video.videoHeight || 0 };
      URL.revokeObjectURL(url);
      resolve(meta);
    };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this video file.')); };
    video.src = url;
  });
}

// Capture a poster frame (~0.5s in) and upload it via the existing ImgBB proxy.
export async function captureThumbnail(file, trimStart = 0, clipDuration = 30) {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = reject;
      video.src = url;
    });
    const clipStart = Math.max(0, Number(trimStart) || 0);
    const clipLength = Math.max(0.25, Number(clipDuration) || 1);
    await new Promise((resolve, reject) => {
      video.onseeked = resolve;
      video.onerror = reject;
      video.currentTime = Math.max(0, Math.min((video.duration || 1) - 0.05, clipStart + Math.min(0.5, clipLength / 2)));
    });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 360;
    canvas.height = video.videoHeight || 640;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob) return '';
    const form = new FormData();
    form.append('image', new File([blob], 'reel-cover.jpg', { type: 'image/jpeg' }));
    const res = await fetch(`${getApiBase()}/api/upload`, { method: 'POST', body: form });
    const data = await res.json().catch(() => ({}));
    return data.url || '';
  } catch {
    return '';
  } finally {
    URL.revokeObjectURL(url);
  }
}
