'use client';
// Browser-side compression, loaded lazily ONLY when the user uploads a reel.
// FFmpeg WASM + core are fetched from CDN on demand and never bundled into
// normal page loads. Any failure falls back to the original file (caller
// still enforces the server-side size cap).
export async function compressVideo(file, onProgress) {
  const [{ FFmpeg }, { fetchFile, toBlobURL }] = await Promise.all([
    import(/* webpackIgnore: true */ 'https://esm.sh/@ffmpeg/ffmpeg@0.12.15/+esm'),
    import(/* webpackIgnore: true */ 'https://esm.sh/@ffmpeg/util@0.12.2/+esm'),
  ]);
  const ffmpeg = new FFmpeg();
  ffmpeg.on('progress', ({ progress }) => {
    if (Number.isFinite(progress)) onProgress?.(Math.round(Math.min(1, Math.max(0, progress)) * 100));
  });
  const coreURL = await toBlobURL('https://esm.sh/@ffmpeg/core@0.12.10/esm/ffmpeg-core.js', 'text/javascript');
  const wasmURL = await toBlobURL('https://esm.sh/@ffmpeg/core@0.12.10/esm/ffmpeg-core.wasm', 'application/wasm');
  await ffmpeg.load({ coreURL, wasmURL });
  const input = 'input.mp4';
  const output = 'output.mp4';
  await ffmpeg.writeFile(input, await fetchFile(file));
  await ffmpeg.exec([
    '-i', input,
    '-vf', "scale='min(720,iw)':-2",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
    '-maxrate', '1400k', '-bufsize', '2800k',
    '-c:a', 'aac', '-b:a', '96k',
    '-movflags', '+faststart',
    output,
  ]);
  const data = await ffmpeg.readFile(output);
  const blob = new Blob([data.buffer], { type: 'video/mp4' });
  try { ffmpeg.terminate(); } catch {}
  return new File([blob], 'reel.mp4', { type: 'video/mp4' });
}
