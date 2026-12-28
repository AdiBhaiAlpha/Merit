'use client';

// Browser-side reel rendering. FFmpeg WASM is loaded only when a user publishes.
// The source is trimmed, filtered, scaled and optionally given a local music track
// before the resulting MP4 is sent to the existing private R2 upload flow.
const VIDEO_FILTERS = {
  none: '',
  vivid: 'eq=contrast=1.12:saturation=1.35',
  warm: 'eq=contrast=1.07:saturation=1.16:brightness=0.02',
  mono: 'hue=s=0',
  soft: 'eq=contrast=1.04:saturation=0.82:brightness=0.01',
};

function getAudioExtension(file) {
  const match = String(file?.name || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const ext = match?.[1] || '';
  return ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'webm', 'mp4'].includes(ext) ? ext : 'mp3';
}

export async function compressVideo(file, onProgress, { start = 0, duration, effect = 'none', musicFile = null } = {}) {
  const clipStart = Math.max(0, Number(start) || 0);
  const requestedDuration = Number(duration);
  if (!Number.isFinite(requestedDuration) || requestedDuration <= 0) {
    throw new Error('Set a valid clip length before rendering.');
  }
  const clipDuration = Math.max(0.25, requestedDuration);

  const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
    import(/* webpackIgnore: true */ 'https://esm.sh/@ffmpeg/ffmpeg@0.12.15/+esm'),
    import(/* webpackIgnore: true */ 'https://esm.sh/@ffmpeg/util@0.12.2/+esm'),
  ]);

  const ffmpeg = new FFmpeg();
  ffmpeg.on('progress', ({ progress }) => {
    if (Number.isFinite(progress)) onProgress?.(Math.round(Math.min(1, Math.max(0, progress)) * 100));
  });

  try {
    const coreURL = await toBlobURL('https://esm.sh/@ffmpeg/core@0.12.10/esm/ffmpeg-core.js', 'text/javascript');
    const wasmURL = await toBlobURL('https://esm.sh/@ffmpeg/core@0.12.10/esm/ffmpeg-core.wasm', 'application/wasm');
    await ffmpeg.load({ coreURL, wasmURL });

    const input = 'merit-source.mp4';
    const output = 'merit-reel.mp4';
    await ffmpeg.writeFile(input, await fetchFile(file));

    const filterParts = ["scale='min(720,iw)':-2"];
    const chosenFilter = VIDEO_FILTERS[effect] || '';
    if (chosenFilter) filterParts.push(chosenFilter);

    const args = ['-ss', clipStart.toFixed(3), '-i', input];
    if (musicFile) {
      const music = `merit-music.${getAudioExtension(musicFile)}`;
      await ffmpeg.writeFile(music, await fetchFile(musicFile));
      // The selected local music track becomes the reel soundtrack. Loop it as
      // needed and stop exactly at the chosen clip duration.
      args.push('-stream_loop', '-1', '-i', music);
    }

    args.push(
      '-t', clipDuration.toFixed(3),
      '-vf', filterParts.join(','),
      '-map', '0:v:0',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '26',
      '-maxrate', '1400k',
      '-bufsize', '2800k',
    );

    if (musicFile) {
      args.push('-map', '1:a:0', '-c:a', 'aac', '-b:a', '128k', '-shortest');
    } else {
      args.push('-map', '0:a:0?', '-c:a', 'aac', '-b:a', '96k');
    }

    args.push('-movflags', '+faststart', output);
    await ffmpeg.exec(args);

    const data = await ffmpeg.readFile(output);
    const blob = new Blob([data.buffer], { type: 'video/mp4' });
    return new File([blob], 'Merit-Reel.mp4', { type: 'video/mp4' });
  } finally {
    try { ffmpeg.terminate(); } catch {}
  }
}
