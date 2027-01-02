'use client';
import { useState } from 'react';

export default function Avatar({ name = '', src = '', size = 42, ring = true }) {
  const [imgError, setImgError] = useState(false);
  const showImg = Boolean(src) && !imgError;
  return (
    <span
      className={`avatar-spin shrink-0 ${showImg ? '' : 'avatar-default'}`}
      style={{
        width: size, height: size,
        boxShadow: ring ? '0 0 0 1px rgba(5,5,5,.12)' : undefined,
      }}
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" onError={() => setImgError(true)} />
      ) : (
        // role="img" is required for aria-label to be valid here (Lighthouse
        // "Elements use prohibited ARIA attributes" otherwise).
        <span className="grid h-full w-full place-items-center overflow-hidden" role="img" aria-label={name || undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/avatars/default-pfp.svg" alt="" className="h-full w-full" draggable={false} loading="lazy" decoding="async" />
        </span>
      )}
    </span>
  );
}
