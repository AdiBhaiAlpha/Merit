'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, AudioLines, Clapperboard, Music2, Scissors, WandSparkles, X } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';
import { captureThumbnail, confirmUpload, getIdToken, MAX_BYTES, MAX_DURATION, probeVideo, requestUploadUrl, uploadToR2 } from '@/lib/reelsClient';
import { compressVideo } from '@/lib/videoCompress';
import { invalidateCache } from '@/lib/db';
import { useSession } from '@/lib/client';

const MAX_MUSIC_BYTES = 20 * 1024 * 1024;
const EFFECTS = {
  none: { label: 'Original', preview: 'none' },
  vivid: { label: 'Vivid', preview: 'saturate(1.35) contrast(1.08)' },
  warm: { label: 'Warm', preview: 'sepia(.22) saturate(1.15)' },
  mono: { label: 'Black & white', preview: 'grayscale(1)' },
  soft: { label: 'Soft', preview: 'saturate(.82) contrast(1.04)' },
};

function formatSeconds(value) {
  const seconds = Math.max(0, Number(value) || 0);
  const minutes = Math.floor(seconds / 60);
  const remainder = (seconds - minutes * 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${remainder}`;
}

export default function CreateReelPage() {
  const session = useSession();
  const router = useRouter();
  const previewRef = useRef(null);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [meta, setMeta] = useState(null);
  const [trimStart, setTrimStart] = useState(0);
  const [clipLength, setClipLength] = useState(0);
  const [musicFile, setMusicFile] = useState(null);
  const [musicUrl, setMusicUrl] = useState('');
  const [effect, setEffect] = useState('none');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  useEffect(() => { if (session === null) router.replace('/login?next=/reels/create'); }, [session, router]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (musicUrl) URL.revokeObjectURL(musicUrl); }, [musicUrl]);
  useEffect(() => {
    const video = previewRef.current;
    if (!video || !meta) return;
    const seekToSelection = () => {
      if (Math.abs(video.currentTime - trimStart) > 0.25) video.currentTime = trimStart;
    };
    if (video.readyState >= 1) seekToSelection();
    else video.addEventListener('loadedmetadata', seekToSelection, { once: true });
    return () => video.removeEventListener('loadedmetadata', seekToSelection);
  }, [previewUrl, meta, trimStart]);

  const trimEnd = Math.min(meta?.duration || 0, trimStart + clipLength);
  const maxTrimStart = Math.max(0, (meta?.duration || 0) - clipLength);
  const selectedEffect = EFFECTS[effect] || EFFECTS.none;
  const editsRequired = Boolean(
    musicFile || effect !== 'none' || trimStart > 0.05 || (meta && clipLength < meta.duration - 0.05),
  );
  const sourceDurationLabel = useMemo(() => (meta ? formatSeconds(meta.duration) : ''), [meta]);

  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    if (f.type !== 'video/mp4') { setError('Please choose an MP4 video.'); return; }
    if (f.size > MAX_BYTES) { setError(`Video exceeds the ${Math.round(MAX_BYTES / 1024 / 1024)}MB source limit.`); return; }
    try {
      const probed = await probeVideo(f);
      if (!probed.duration || !Number.isFinite(probed.duration)) throw new Error('Could not read this video duration.');
      setFile(f);
      setMeta(probed);
      setTrimStart(0);
      setClipLength(Math.min(MAX_DURATION, probed.duration));
      setEffect('none');
      setPreviewUrl(URL.createObjectURL(f));
    } catch (err) {
      setError(err.message || 'Could not read this video.');
    }
  };

  const pickMusic = (e) => {
    const track = e.target.files?.[0];
    e.target.value = '';
    if (!track) return;
    setError('');
    if (!track.type.startsWith('audio/')) { setError('Choose an audio file for the music track.'); return; }
    if (track.size > MAX_MUSIC_BYTES) { setError('Music file must be 20MB or smaller.'); return; }
    setMusicFile(track);
    setMusicUrl(URL.createObjectURL(track));
  };

  const resetEditor = () => {
    setFile(null);
    setMeta(null);
    setPreviewUrl('');
    setTrimStart(0);
    setClipLength(0);
    setMusicFile(null);
    setMusicUrl('');
    setEffect('none');
    setError('');
  };

  const seekPreview = (time) => {
    const video = previewRef.current;
    if (video && Number.isFinite(time)) {
      video.currentTime = Math.max(0, Math.min(time, (meta?.duration || 0) - 0.05));
    }
  };

  const publish = async () => {
    if (!file || busy) return;
    if (!clipLength || clipLength > MAX_DURATION || clipLength + trimStart > (meta?.duration || 0) + 0.05) {
      setError(`Select a clip from ${0.5} to ${MAX_DURATION} seconds.`);
      return;
    }
    abortRef.current = new AbortController();
    setError('');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in with email or Google to upload reels (legacy accounts cannot upload video yet).');

      setBusy('editing'); setProgress(0);
      let uploadFile;
      try {
        uploadFile = await compressVideo(file, setProgress, {
          start: trimStart,
          duration: clipLength,
          effect,
          musicFile,
        });
      } catch (editError) {
        if (editsRequired) {
          throw new Error(`Could not render the selected trim/music/effect. Check your connection and try again. ${editError?.message || ''}`.trim());
        }
        // Only an already-valid, unedited <=30s source may bypass the browser encoder.
        uploadFile = file;
      }
      if (uploadFile.size > MAX_BYTES) throw new Error(`Edited video is too large (${(uploadFile.size / 1024 / 1024).toFixed(1)}MB). Choose a shorter clip or smaller source.`);

      setBusy('uploading'); setProgress(0);
      const finalDuration = Math.min(MAX_DURATION, clipLength);
      const { videoId, objectKey, uploadUrl } = await requestUploadUrl({ fileSize: uploadFile.size, mimeType: 'video/mp4', duration: finalDuration });
      await uploadToR2(uploadUrl, uploadFile, { onProgress: setProgress, signal: abortRef.current.signal });

      setBusy('thumbnail');
      const thumbnailUrl = await captureThumbnail(file, trimStart, finalDuration).catch(() => '');

      setBusy('publishing');
      await confirmUpload({
        videoId, objectKey, caption: caption.trim(), thumbnailUrl,
        duration: finalDuration, width: meta?.width, height: meta?.height, visibility,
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

  const busyLabel = busy === 'editing' ? 'Rendering your reel…' : busy === 'uploading' ? 'Uploading…' : busy === 'thumbnail' ? 'Preparing cover…' : busy === 'publishing' ? 'Publishing…' : '';
  const sourceHasMoreThanLimit = Boolean(meta && meta.duration > MAX_DURATION + 0.05);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <button type="button" className="mb-3 inline-flex items-center gap-1.5 text-[14px] font-bold text-[var(--g700)]" onClick={() => router.push('/reels')}>
          <ArrowLeft size={16} /> Back to Reels
        </button>
        <h1 className="page-title">Create reel</h1>
        <p className="page-sub mb-4">Choose an MP4, trim any section to {MAX_DURATION} seconds, add your own music and apply a simple video effect before publishing.</p>
        {error && <p className="form-error mb-3" role="alert">{error}</p>}

        <section className="glass-card grid gap-4">
          {!previewUrl ? (
            <label className="reel-create-drop">
              <Clapperboard size={34} className="text-[var(--ink3)]" />
              <span>Choose a video</span>
              <small>MP4 · long clips can be trimmed to {MAX_DURATION}s · max {Math.round(MAX_BYTES / 1024 / 1024)}MB source</small>
              <input type="file" accept="video/mp4,.mp4" className="hidden" onChange={pick} aria-label="Choose a video to edit" />
            </label>
          ) : (
            <>
              <div className="reel-editor-preview">
                <video
                  ref={previewRef}
                  src={previewUrl}
                  controls
                  playsInline
                  muted
                  className="reel-create-preview"
                  style={{ filter: selectedEffect.preview }}
                  onLoadedMetadata={() => seekPreview(trimStart)}
                  onTimeUpdate={(e) => {
                    const video = e.currentTarget;
                    if (video.currentTime >= trimEnd) {
                      video.pause();
                      video.currentTime = trimStart;
                    }
                    if (video.currentTime < trimStart) video.currentTime = trimStart;
                  }}
                  aria-label="Reel edit preview"
                />
                <div className="reel-preview-meta"><span>{sourceDurationLabel} source</span><span>Preview: {formatSeconds(clipLength)}</span></div>
              </div>

              <section className="reel-editor-section" aria-labelledby="reel-trim-heading">
                <div className="flex items-center gap-2">
                  <Scissors size={18} className="text-[var(--g700)]" />
                  <h2 id="reel-trim-heading" className="text-[15px] font-bold">Trim your clip</h2>
                </div>
                <p className="text-[12.5px] text-[var(--ink3)]">
                  {sourceHasMoreThanLimit ? `Your ${sourceDurationLabel} video is longer than the ${MAX_DURATION}s limit. Choose any section.` : `Choose the section to publish (up to ${MAX_DURATION}s).`}
                </p>
                <label className="field-label">
                  Clip start · {formatSeconds(trimStart)}
                  <input
                    className="reel-range"
                    type="range"
                    min="0"
                    max={maxTrimStart.toFixed(1)}
                    step="0.1"
                    value={Math.min(trimStart, maxTrimStart)}
                    onChange={(e) => { const next = Number(e.target.value); setTrimStart(next); seekPreview(next); }}
                    aria-label="Clip start time"
                  />
                </label>
                <label className="field-label">
                  Clip length · {formatSeconds(clipLength)} (ends at {formatSeconds(trimEnd)})
                  <input
                    className="reel-range"
                    type="range"
                    min={Math.min(1, meta?.duration || 1)}
                    max={Math.min(MAX_DURATION, meta?.duration || MAX_DURATION)}
                    step="0.1"
                    value={clipLength}
                    onChange={(e) => {
                      const next = Number(e.target.value);
                      setClipLength(next);
                      setTrimStart((current) => Math.min(current, Math.max(0, meta.duration - next)));
                    }}
                    aria-label="Clip length in seconds"
                  />
                </label>
                {sourceHasMoreThanLimit && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="chip-btn !py-1.5" onClick={() => { setTrimStart(0); seekPreview(0); }}>Use first {MAX_DURATION}s</button>
                    <button type="button" className="chip-btn !py-1.5" onClick={() => { const start = maxTrimStart; setTrimStart(start); seekPreview(start); }}>Use last {MAX_DURATION}s</button>
                  </div>
                )}
              </section>

              <section className="reel-editor-section" aria-labelledby="reel-sound-heading">
                <div className="flex items-center gap-2">
                  <Music2 size={18} className="text-[var(--g700)]" />
                  <h2 id="reel-sound-heading" className="text-[15px] font-bold">Add music</h2>
                </div>
                <p className="text-[12.5px] text-[var(--ink3)]">Add an audio file from your device. It replaces the source video audio for this published clip.</p>
                <label className="upload-label w-fit">
                  <AudioLines size={15} /> {musicFile ? 'Change music' : 'Choose music'}
                  <input type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.webm" className="hidden" onChange={pickMusic} aria-label="Choose a music file" />
                </label>
                {musicFile && (
                  <div className="grid gap-1">
                    <span className="truncate text-[13px] font-semibold text-[var(--ink2)]">{musicFile.name}</span>
                    <audio src={musicUrl} controls preload="metadata" className="reel-music-preview" aria-label="Preview selected music" />
                    <button type="button" className="meta-link w-fit" onClick={() => { setMusicFile(null); setMusicUrl(''); }}>Remove music</button>
                  </div>
                )}
              </section>

              <section className="reel-editor-section" aria-labelledby="reel-effects-heading">
                <div className="flex items-center gap-2">
                  <WandSparkles size={18} className="text-[var(--g700)]" />
                  <h2 id="reel-effects-heading" className="text-[15px] font-bold">Video effect</h2>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a video effect">
                  {Object.entries(EFFECTS).map(([id, option]) => (
                    <button
                      key={id}
                      type="button"
                      className={`settings-cat-pill ${effect === id ? 'is-active' : ''}`}
                      aria-pressed={effect === id}
                      onClick={() => setEffect(id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </section>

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
                  <button type="button" className="chip-btn" onClick={resetEditor}><X size={15} /> Remove video</button>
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
