'use client';
import { useRef, useState } from 'react';

// Adaptive feed image preview:
// - Portrait (ratio < 0.85): 1:1 preview container, whole image visible via contain
// - Square / near-square (0.85..1.05): natural ratio, full width
// - Landscape (> 1.05): natural ratio, full width (panorama capped at 3:1 contain)
// - Unknown dimensions: safe 1:1 placeholder until decode, then reclassify
// Original image file and ratio are never modified; the full viewer shows it uncropped.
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
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [natural, setNatural] = useState(null);

  // Dimension resolution order: props (imagesMeta), then browser natural size.
  const w = natural?.w || width || 0;
  const h = natural?.h || height || 0;
  const ratio = w > 0 && h > 0 ? w / h : null;

  const isPortrait = ratio !== null && ratio < 0.85;
  const isPanoramic = ratio !== null && ratio > 3;
  // Compact preview: portrait → 1:1 square container; unknown → 1:1 safe box;
  // square/landscape → their natural ratio (panorama clamped to 3:1).
  const previewRatio = fill
    ? undefined
    : compact
      ? (ratio === null || isPortrait ? '1 / 1' : isPanoramic ? '3 / 1' : String(ratio))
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

  return (
    <span
      className={`media-img-wrap ${loaded ? 'is-loaded' : ''} ${fill ? 'media-img-fill' : ''} ${compact ? 'media-img-preview' : ''} ${className}`}
      style={wrapStyle}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      aria-label={onClick ? alt || 'View media' : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        width={width || undefined}
        height={height || undefined}
        className={`media-img ${useContain ? 'media-img-contain' : ''}`}
        onLoad={handleLoad}
        onError={() => setError(true)}
      />
    </span>
  );
}
