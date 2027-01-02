'use client';
import { useState } from 'react';
import Image from 'next/image';
import { isOptimizableImageSrc } from '@/lib/imageSrc';

export default function Avatar({ name = '', src = '', size = 42, ring = true }) {
  const [imgError, setImgError] = useState(false);
  const showImg = Boolean(src) && !imgError;
  return (
    <span
      className={`avatar-spin shrink-0 ${showImg ? '' : 'avatar-default'}`}
      style={{
        width: size, height: size, position: 'relative',
        boxShadow: ring ? '0 0 0 1px rgba(5,5,5,.12)' : undefined,
      }}
    >
      {showImg ? (
        isOptimizableImageSrc(src) ? (
          // Optimizer serves a right-sized WebP/AVIF instead of the full
          // upload (avatars are displayed at <= ~200px).
          <Image
            src={src}
            alt=""
            fill
            sizes={`${size}px`}
            className="h-full w-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" width={size} height={size} className="h-full w-full object-cover" loading="lazy" decoding="async" onError={() => setImgError(true)} />
        )
      ) : (
        // role="img" is required for aria-label to be valid here (Lighthouse
        // "Elements use prohibited ARIA attributes" otherwise).
        <span className="grid h-full w-full place-items-center overflow-hidden" role="img" aria-label={name || undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/avatars/default-pfp.svg" alt="" width={size} height={size} className="h-full w-full" draggable={false} loading="lazy" decoding="async" />
        </span>
      )}
    </span>
  );
}
