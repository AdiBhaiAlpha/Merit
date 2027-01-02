'use client';
import { useRef, useState } from 'react';
import Image from 'next/image';
import { isOptimizableImageSrc } from '@/lib/imageSrc';

// Intrinsic sizes of the app's own static assets in public/assets/images
// (after their one-time resize). Lets the feed reserve the correct aspect
// ratio before the image loads — the seeded/production posts that reference
// these files carry no dimensions, and without this every landscape photo
// starts as a 1:1 box and then collapses (layout shift). Keys are basenames.
const KNOWN_IMAGE_SIZES = {
  '1797797993531.jpg': { w: 1920, h: 1080 },
  '1797843250837.jpg': { w: 2048, h: 1523 },
  '1797848209556.jpg': { w: 1079, h: 604 },
  'avatar-url-1797777281856.jpg': { w: 386, h: 512 },
  'avatar-url-1797823026889.jpg': { w: 1024, h: 1024 },
  'avatar-url-1797824545754.jpg': { w: 374, h: 512 },
  'avatar-url-1797828048351.jpg': { w: 300, h: 512 },
  'avatar-url-1797833681665.png': { w: 512, h: 512 },
  'avatar-url-1797842378874.jpg': { w: 240, h: 512 },
  'avatar-url-1797843550815.jpg': { w: 510, h: 512 },
  'avatar-url-1797855464943.jpg': { w: 512, h: 386 },
  'avatar-url-1797858134171.jpg': { w: 384, h: 512 },
  'avatar-url-1797864680253.png': { w: 396, h: 512 },
  'avatar-url-1797870829822.png': { w: 300, h: 300 },
};

function knownSizeFor(src) {
  if (!src || typeof src !== 'string') return null;
  try {
    const base = decodeURIComponent(src.split(/[?#]/)[0]).split('/').pop();
    return KNOWN_IMAGE_SIZES[base] || null;
  } catch {
    return null;
  }
}

// Adaptive feed image preview:
// - Portrait (ratio < 0.85): 1:1 preview container, whole image visible via contain
// - Square / near-square (0.85..1.05): natural ratio, full width
// - Landscape (> 1.05): natural ratio, full width (panorama capped at 3:1 contain)
// - Unknown dimensions: 4:3 placeholder reserve until decode, then reclassify
//   (closer to typical photo ratios than 1:1, so the post-decode layout shift is smaller)
// The wrapper reserves the ratio (no layout shift) and the image is served
// through the Next.js optimizer (resized + WebP/AVIF) where the source
// allows it; blob:/data:/unknown-host sources fall back to a plain <img>.
export default function MediaImage({
  src,
  alt = '',
  width,
  height,
  fill = false,
  priority = false,
  className = '',
  onClick,
  compact = false,
  sizes,
  quality,
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [natural, setNatural] = useState(null);

  // Dimension resolution order: decoded natural size, explicit props
  // (imagesMeta), then the known-size manifest for the app's static assets.
  const known = knownSizeFor(src);
  const w = natural?.w || width || known?.w || 0;
  const h = natural?.h || height || known?.h || 0;
  const ratio = w > 0 && h > 0 ? w / h : null;

  const isPortrait = ratio !== null && ratio < 0.85;
  const isPanoramic = ratio !== null && ratio > 3;
  // Compact preview: portrait → 1:1 square container; unknown → 4:3 reserve box
  // (typical photo ratio, so the shift at decode/reclassify is minimized);
  // square/landscape → their natural ratio (panorama clamped to 3:1).
  const previewRatio = fill
    ? undefined
    : compact
      ? (ratio === null ? '4 / 3' : isPortrait ? '1 / 1' : isPanoramic ? '3 / 1' : String(ratio))
      : (ratio === null ? '1 / 1' : isPortrait ? '1 / 1' : isPanoramic ? '3 / 1' : String(ratio));
  const useContain = compact || isPortrait || isPanoramic || ratio === null;

  const reveal = () => requestAnimationFrame(() => setLoaded(true));
  const handleLoad = () => {
    const el = imgRef.current;
    if (el?.naturalWidth && el?.naturalHeight) setNatural({ w: el.naturalWidth, h: el.naturalHeight });
    if (el && typeof el.decode === 'function') el.decode().then(reveal).catch(reveal);
    else reveal();
  };

  const wrapStyle = fill ? undefined : { aspectRatio: previewRatio };

  if (!src || error) {
    return (
      <span
        className={`media-img-wrap media-img-fallback ${className}`}
        style={wrapStyle}
        aria-hidden="true"
      />
    );
  }

  const imgClass = `media-img ${useContain ? 'media-img-contain' : ''}`;

  return (
    <span
      className={`media-img-wrap ${loaded ? 'is-loaded' : ''} ${fill ? 'media-img-fill' : ''} ${compact ? 'media-img-preview' : ''} ${className}`}
      style={wrapStyle}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(e); } } : undefined}
      aria-label={onClick ? alt || 'View media' : undefined}
    >
      {isOptimizableImageSrc(src) ? (
        <Image
          ref={imgRef}
          src={src}
          alt={alt}
          fill
          sizes={sizes || '(max-width: 680px) calc(100vw - 44px), (max-width: 900px) calc(100vw - 280px), 620px'}
          quality={quality}
          priority={priority}
          loading={priority ? undefined : 'lazy'}
          decoding="async"
          className={imgClass}
          onLoad={handleLoad}
          onError={() => setError(true)}
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          width={width || known?.w || undefined}
          height={height || known?.h || undefined}
          className={imgClass}
          onLoad={handleLoad}
          onError={() => setError(true)}
        />
      )}
    </span>
  );
}
