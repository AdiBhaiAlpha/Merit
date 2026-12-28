'use client';
import { useEffect, useRef, useState } from 'react';
import { ImageOff, RotateCcw } from 'lucide-react';

/**
 * Adaptive image component for Merit Feed, multi-image grids, and media cards.
 * - When `compact` is true (single-image feed post):
 *   - Portrait (ratio < 0.85): 1:1 container with object-fit: contain and neutral background.
 *   - Square / near-square (0.85 <= ratio <= 1.05): natural proportions filling width.
 *   - Landscape (ratio > 1.05): natural aspect ratio filling width (with sensible max-height for panoramic).
 *   - Unknown dimensions: safe temporary 4:3 placeholder until browser naturalWidth/naturalHeight resolve.
 * - When `fill` is true (multi-image grids, cards): fills parent container with object-fit: cover.
 */
export default function MediaImage({
  src,
  alt = '',
  width,
  height,
  fill = false,
  compact = false,
  priority = false,
  className = '',
  onClick,
}) {
  const imgRef = useRef(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [naturalDims, setNaturalDims] = useState(null);

  // Reset state when src or retry changes
  useEffect(() => {
    setLoaded(false);
    setError(false);
    setNaturalDims(null);

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
      setLoaded(true);
    }
  }, [src, retryTick]);

  const handleLoad = (e) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
    }
    setLoaded(true);
  };

  // Resolve dimensions: props (imagesMeta / post dims) -> browser naturalWidth/Height -> null
  const resolvedW = width && width > 0 ? width : naturalDims?.w || null;
  const resolvedH = height && height > 0 ? height : naturalDims?.h || null;
  const ratio = resolvedW && resolvedH ? resolvedW / resolvedH : null;

  const isPortrait = compact && ratio !== null && ratio < 0.85;
  const isPanoramic = compact && ratio !== null && ratio > 2.5;

  // Determine wrapper aspect-ratio style
  let wrapStyle = undefined;
  if (!fill) {
    if (compact) {
      if (ratio === null) {
        // Safe temporary placeholder before dimensions are known
        wrapStyle = { aspectRatio: '4 / 3' };
      } else if (isPortrait) {
        wrapStyle = { aspectRatio: '1 / 1' };
      } else if (isPanoramic) {
        wrapStyle = { aspectRatio: `${resolvedW} / ${resolvedH}`, maxHeight: '420px' };
      } else {
        wrapStyle = { aspectRatio: `${resolvedW} / ${resolvedH}` };
      }
    } else if (resolvedW && resolvedH) {
      wrapStyle = { aspectRatio: `${resolvedW} / ${resolvedH}` };
    }
  }

  const imgStyle = compact
    ? {
        objectFit: 'contain',
        width: '100%',
        height: isPortrait || ratio === null ? '100%' : 'auto',
        ...(isPanoramic ? { maxHeight: '420px' } : {}),
      }
    : undefined;

  if (error) {
    return (
      <span
        className={`media-img-wrap media-img-fallback ${fill ? 'media-img-fill' : ''} ${className}`}
        style={wrapStyle || { aspectRatio: '4 / 3' }}
        role="img"
        aria-label={alt || 'Image failed to load'}
      >
        <span className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-4 text-center text-[12.5px] font-semibold text-[var(--ink3)]">
          <ImageOff size={22} aria-hidden="true" />
          <span>Couldn&apos;t load image</span>
          <button
            type="button"
            className="chip-btn !py-1 !px-2.5 !text-[12px]"
            onClick={(e) => {
              e.stopPropagation();
              setRetryTick((t) => t + 1);
            }}
          >
            <RotateCcw size={12} /> Retry
          </button>
        </span>
      </span>
    );
  }

  const wrapClasses = [
    'media-img-wrap',
    fill ? 'media-img-fill' : '',
    compact ? 'media-img-compact-wrap' : '',
    isPortrait ? 'media-img-portrait' : '',
    loaded ? 'is-loaded' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span
      className={wrapClasses}
      style={wrapStyle}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(e);
              }
            }
          : undefined
      }
      aria-label={onClick ? alt || 'View image' : undefined}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={retryTick}
        ref={imgRef}
        src={src}
        alt={alt}
        className={`media-img ${compact ? 'media-img-compact' : ''}`}
        style={imgStyle}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        onLoad={handleLoad}
        onError={() => setError(true)}
      />
    </span>
  );
}
