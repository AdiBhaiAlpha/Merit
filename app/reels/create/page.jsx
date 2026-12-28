'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Clapperboard, X } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import { captureThumbnail, confirmUpload, getIdToken, MAX_BYTES, MAX_DURATION, probeVideo, requestUploadUrl, uploadToR2 } from '@/lib/reelsClient';
import { compressVideo } from '@/lib/videoCompress';
import { invalidateCache } from '@/lib/db';
import { useSession } from '@/lib/client';

export default function CreateReelPage() {
  const session = useSession();
  const router = useRouter();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [meta, setMeta] = useState(null);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => { if (session === null) router.replace('/login?next=/reels/create'); }, [session, router]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError('');
    if (f.type !== 'video/mp4') { setError('Only MP4 videos are accepted.'); return; }
    if (f.size > MAX_BYTES) { setError(`Video exceeds the ${Math.round(MAX_BYTES / 1024 / 1024)}MB limit.`); return; }
    try {
      const probed = await probeVideo(f);
      if (probed.duration > MAX_DURATION) { setError(`Videos must be ${MAX_DURATION} seconds or shorter (yours is ${Math.round(probed.duration)}s).`); return; }
      setFile(f);
      setMeta(probed);
      setPreviewUrl(URL.createObjectURL(f));
    } catch (err) {
      setError(err.message || 'Could not read this video.');
    }
  };

  const publish = async () => {
    if (!file || busy) return;
    abortRef.current = new AbortController();
    setError('');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in with email or Google to upload reels (legacy accounts cannot upload video yet).');

      setBusy('compressing'); setProgress(0);
      let uploadFile = file;
      try {
        uploadFile = await compressVideo(file, setProgress);
      } catch {
        uploadFile = file; // controlled fallback: original, still size-checked below
      }
      if (uploadFile.size > MAX_BYTES) throw new Error(`Video is too large after compression (${(uploadFile.size / 1024 / 1024).toFixed(1)}MB). Please use a shorter clip.`);

      setBusy('uploading'); setProgress(0);
      const { videoId, objectKey, uploadUrl } = await requestUploadUrl({ fileSize: uploadFile.size, mimeType: 'video/mp4', duration: meta?.duration });
      await uploadToR2(uploadUrl, uploadFile, { onProgress: setProgress, signal: abortRef.current.signal });

      setBusy('thumbnail');
      const thumbnailUrl = await captureThumbnail(file).catch(() => '');

      setBusy('publishing');
      await confirmUpload({
        videoId, objectKey, caption: caption.trim(), thumbnailUrl,
        duration: meta?.duration, width: meta?.width, height: meta?.height, visibility,
        ownerUsername: session.username, ownerName: session.name, ownerAvatar: session.avatar || '',
      });
      invalidateCache(['reels']);
      router.push('/reels');
    } catch (err) {
      if (err.message !== 'Upload cancelled') setError(err.message || 'Upload failed. Please try again.');
      setBusy('');
      setProgress(0);
    }
  };

  if (!session) return null;

  const busyLabel = busy === 'compressing' ? 'Compressing video…' : busy === 'uploading' ? 'Uploading…' : busy === 'thumbnail' ? 'Preparing cover…' : busy === 'publishing' ? 'Publishing…' : '';

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <Link href="/reels" className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--g700)]"><ArrowLeft size={16} /> Back to Reels</Link>
        <h1 className="page-title">Create reel</h1>
        <p className="page-sub mb-4">MP4 only, up to {MAX_DURATION} seconds. Videos are compressed in your browser, then uploaded securely.</p>
        {error && <p className="form-error mb-3" role="alert">{error}</p>}

        <section className="glass-card grid gap-3">
          {!previewUrl ? (
            <label className="reel-create-drop">
              <Clapperboard size={34} className="text-[var(--ink3)]" />
              <span>Choose a video</span>
              <small>MP4 · max {MAX_DURATION}s · recommended 720×1280 portrait</small>
              <input type="file" accept="video/mp4" className="hidden" onChange={pick} aria-label="Choose a video to upload" />
            </label>
          ) : (
            <>
              <video src={previewUrl} controls playsInline muted className="reel-create-preview" />
              <label className="field-label">Caption
                <textarea className="field-input" rows={3} maxLength={500} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Write a caption…" />
              </label>
              <label className="field-label">Who can watch this reel?
                <select className="field-input" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                  <option value="public">Public (any signed-in user)</option>
                  <option value="private">Only me</option>
                </select>
              </label>
              {busy && (
                <div>
                  <div className="mp-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={busyLabel}>
                    <span style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-1 text-[13px] text-[var(--ink3)]">{busyLabel} {progress}%</p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="primary-btn" disabled={!!busy} onClick={publish}>{busy ? 'Working…' : 'Publish reel'}</button>
                {busy ? (
                  <button type="button" className="chip-btn" onClick={() => abortRef.current?.abort()}>Cancel upload</button>
                ) : (
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() => { setFile(null); setMeta(null); setPreviewUrl(''); setError(''); }}
                  >
                    <X size={15} /> Remove video
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </main>
      <RightPanel />
    </div>
  );
}
