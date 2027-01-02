// Which image sources may go through the Next.js image optimizer
// (next/image), mirroring `remotePatterns` in next.config.mjs. Anything else
// (blob:/data: previews, SVGs, unknown remote hosts) must render as a plain
// <img> — next/image throws for unconfigured remote hosts, and SVGs are not
// optimized by default.

const ALLOWED_REMOTE_HOSTS = new Set([
  'i.ibb.co',
  'storage.googleapis.com',
  'firebasestorage.googleapis.com',
]);

const ALLOWED_REMOTE_SUFFIXES = [
  '.googleusercontent.com',
  '.r2.dev',
  '.r2.cloudflarestorage.com',
];

export function isOptimizableImageSrc(src) {
  if (!src || typeof src !== 'string') return false;
  if (/^(blob:|data:)/i.test(src)) return false;
  try {
    if (src.startsWith('/')) {
      return !src.split(/[?#]/)[0].toLowerCase().endsWith('.svg');
    }
    const url = new URL(src.startsWith('//') ? `https:${src}` : src);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    if (url.pathname.toLowerCase().endsWith('.svg')) return false;
    return (
      ALLOWED_REMOTE_HOSTS.has(url.hostname) ||
      ALLOWED_REMOTE_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
    );
  } catch {
    return false;
  }
}
