'use client';
import { useId } from 'react';

// Rich, illustrated SVG reactions (Facebook-style): gradient spheres, shading,
// highlights and detailed faces. No emoji, no flat line-art.

export const REACTIONS = [
  { type: 'like', label: 'Like', color: '#1877f2' },
  { type: 'love', label: 'Love', color: '#f02849' },
  { type: 'care', label: 'Care', color: '#f02849' },
  { type: 'haha', label: 'Haha', color: '#f7b500' },
  { type: 'wow', label: 'Wow', color: '#f7b500' },
  { type: 'sad', label: 'Sad', color: '#f7b500' },
  { type: 'angry', label: 'Angry', color: '#e9710f' },
];

export const bnNum = (n) => String(n ?? 0);
export const enNum = (n) => {
  const val = Number(n ?? 0);
  if (val >= 1000000) return `${(val / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (val >= 10000) return `${(val / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(val);
};

const FACE_STOPS = {
  yellow: ['#ffec9e', '#ffd500', '#f9a825'],
  orange: ['#ffc46b', '#ff8a3d', '#e85d04'],
};

function FaceSphere({ uid, tone = 'yellow', children }) {
  const [a, b, c] = FACE_STOPS[tone];
  const gid = `fg-${uid}`;
  const cid = `fc-${uid}`;
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="38%" cy="28%" r="78%">
          <stop offset="0%" stopColor={a} />
          <stop offset="52%" stopColor={b} />
          <stop offset="100%" stopColor={c} />
        </radialGradient>
        <clipPath id={cid}><circle cx="32" cy="32" r="29" /></clipPath>
      </defs>
      <circle cx="32" cy="32" r="29" fill={`url(#${gid})`} stroke="rgba(120,53,0,.22)" strokeWidth="1.2" />
      <g clipPath={`url(#${cid})`}>
        <ellipse cx="21" cy="17" rx="11" ry="6" fill="#fff" opacity=".38" transform="rotate(-22 21 17)" />
        <ellipse cx="34" cy="60" rx="20" ry="8" fill="#7a3b00" opacity=".10" />
        {children}
      </g>
    </svg>
  );
}

const INK = '#5b3a00';

function Face({ type, uid }) {
  const gid = `hg-${uid}`;
  switch (type) {
    case 'haha':
      return (
        <FaceSphere uid={uid} tone="yellow">
          <path d="M16 28q5-6 10 0" stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M38 28q5-6 10 0" stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M19 37Q32 56 45 37Q32 43 19 37Z" fill="#6b3410" />
          <path d="M22 38.5Q32 44 42 38.5L40.5 42Q32 46.5 23.5 42Z" fill="#fff" />
          <path d="M26 47.5Q32 44.5 38 47.5Q35 52 32 52Q29 52 26 47.5Z" fill="#ff8fa3" />
        </FaceSphere>
      );
    case 'wow':
      return (
        <FaceSphere uid={uid} tone="yellow">
          <path d="M17 20q5-4 10-2M37 18q5-2 10 2" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <circle cx="22" cy="29" r="6" fill="#fff" stroke="rgba(120,53,0,.25)" strokeWidth="1" />
          <circle cx="42" cy="29" r="6" fill="#fff" stroke="rgba(120,53,0,.25)" strokeWidth="1" />
          <circle cx="22.5" cy="28" r="2.8" fill="#2b1a00" />
          <circle cx="42.5" cy="28" r="2.8" fill="#2b1a00" />
          <ellipse cx="32" cy="45" rx="5.5" ry="7.5" fill="#6b3410" />
          <ellipse cx="32" cy="48.5" rx="3.4" ry="3" fill="#ff8fa3" />
        </FaceSphere>
      );
    case 'sad':
      return (
        <FaceSphere uid={uid} tone="yellow">
          <path d="M16 21l10 4M48 21l-10 4" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <circle cx="22" cy="31" r="5.5" fill="#fff" stroke="rgba(120,53,0,.25)" strokeWidth="1" />
          <circle cx="42" cy="31" r="5.5" fill="#fff" stroke="rgba(120,53,0,.25)" strokeWidth="1" />
          <circle cx="21" cy="33" r="2.7" fill="#2b1a00" />
          <circle cx="41" cy="33" r="2.7" fill="#2b1a00" />
          <path d="M22 48q10-9 20 0" stroke={INK} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M50 34c3.4 4.6 5 7.4 5 9.8a5 5 0 1 1-10 0c0-2.4 1.6-5.2 5-9.8z" fill="#4da3ff" stroke="#2f80ed" strokeWidth="1" />
          <ellipse cx="48.6" cy="42" rx="1.4" ry="2.2" fill="#bfe0ff" opacity=".8" transform="rotate(-18 48.6 42)" />
        </FaceSphere>
      );
    case 'angry':
      return (
        <FaceSphere uid={uid} tone="orange">
          <path d="M15 21l12 5-1.5 4L15.5 26Z" fill={INK} />
          <path d="M49 21l-12 5 1.5 4 10-4Z" fill={INK} />
          <ellipse cx="22" cy="34" rx="6" ry="4.6" fill="#fff" />
          <ellipse cx="42" cy="34" rx="6" ry="4.6" fill="#fff" />
          <circle cx="24" cy="34.5" r="2.6" fill="#2b1a00" />
          <circle cx="40" cy="34.5" r="2.6" fill="#2b1a00" />
          <path d="M21 49q3-4 6-1t5 1 5-1 6 1" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
        </FaceSphere>
      );
    case 'care':
      return (
        <FaceSphere uid={uid} tone="yellow">
          <circle cx="15" cy="39" r="4.5" fill="#ff9d9d" opacity=".6" />
          <circle cx="49" cy="39" r="4.5" fill="#ff9d9d" opacity=".6" />
          <path d="M18 29q4.5-5 9 0M37 29q4.5-5 9 0" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M25 38q7 6 14 0" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ff7eb3" />
              <stop offset="55%" stopColor="#f02849" />
              <stop offset="100%" stopColor="#c21807" />
            </linearGradient>
          </defs>
          <path d="M32 61C16 50 13 39.5 19 35.5c4-2.7 9.5-1.4 13 3 3.5-4.4 9-5.7 13-3 6 4 3 14.5-13 25.5Z" fill={`url(#${gid})`} stroke="rgba(120,0,20,.25)" strokeWidth="1.2" />
          <ellipse cx="25" cy="41" rx="4" ry="2.4" fill="#fff" opacity=".5" transform="rotate(-24 25 41)" />
        </FaceSphere>
      );
    default:
      return (
        <FaceSphere uid={uid} tone="yellow">
          <circle cx="22" cy="28" r="2.6" fill={INK} /><circle cx="42" cy="28" r="2.6" fill={INK} />
          <path d="M22 38q10 8 20 0" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
        </FaceSphere>
      );
  }
}

function Heart({ uid }) {
  const gid = `ht-${uid}`;
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff8ac2" />
          <stop offset="45%" stopColor="#f02849" />
          <stop offset="100%" stopColor="#b80d26" />
        </linearGradient>
      </defs>
      <path d="M32 56C11 41 6.5 27.5 12.5 18 17.5 10.5 28.5 11.5 32 20.5 35.5 11.5 46.5 10.5 51.5 18 57.5 27.5 53 41 32 56Z" fill={`url(#${gid})`} stroke="rgba(120,0,20,.22)" strokeWidth="1.4" />
      <path d="M14 20.5C17 15 24 14 28 17.5 22 19 17 22 14.5 27 12.8 24.8 12.7 22.6 14 20.5Z" fill="#fff" opacity=".35" />
      <ellipse cx="21" cy="21" rx="6.5" ry="3.6" fill="#fff" opacity=".5" transform="rotate(-26 21 21)" />
      <path d="M20 44c4.5 4 9 7 12 9.5C35 51 39.5 48 44 44c-7 1.8-17 1.8-24 0Z" fill="#7a0016" opacity=".18" />
    </svg>
  );
}

function Thumb({ uid }) {
  const gid = `th-${uid}`;
  const hand = 'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z';
  return (
    <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2=".7" y2="1">
          <stop offset="0%" stopColor="#5da9fb" />
          <stop offset="55%" stopColor="#1877f2" />
          <stop offset="100%" stopColor="#0d5bd7" />
        </linearGradient>
        <clipPath id={`tc-${uid}`}>
          <g transform="translate(5,7) scale(2.25)"><path d={hand} /></g>
        </clipPath>
      </defs>
      {/* white cuff peeking behind the wrist */}
      <rect x="10" y="40" width="19" height="17" rx="4.5" fill="#fff" stroke="#b9c6d4" strokeWidth="1.6" transform="rotate(-7 19 48)" />
      <g transform="translate(5,7) scale(2.25)">
        <path d={hand} fill={`url(#${gid})`} stroke="#0a4fc4" strokeWidth="0.85" strokeLinejoin="round" />
      </g>
      <g clipPath={`url(#tc-${uid})`}>
        <ellipse cx="24" cy="16" rx="17" ry="8" fill="#fff" opacity=".28" transform="rotate(-24 24 16)" />
        <ellipse cx="38" cy="54" rx="20" ry="9" fill="#003a8c" opacity=".18" />
      </g>
    </svg>
  );
}

export function ReactionIcon({ type, size = 26 }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const node =
    type === 'like' ? <Thumb uid={uid} /> :
    type === 'love' ? <Heart uid={uid} /> :
    <Face type={type} uid={uid} />;
  return <span className="reaction-ico" style={{ width: size, height: size }}>{node}</span>;
}

export function ReactionSummary({ reactions = {}, onClick, formatCount }) {
  const counts = {};
  Object.values(reactions || {}).forEach((r) => {
    if (r) counts[r] = (counts[r] || 0) + 1;
  });
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const top = entries.slice(0, 3).map(([t]) => t);
  const total = Object.values(reactions || {}).filter(Boolean).length;
  const fmt = (n) => (formatCount ? formatCount(n) : enNum(n));

  if (!total) {
    return (
      <span className="text-[13px] font-semibold text-[var(--ink3)]">
        {fmt(0)} reactions
      </span>
    );
  }
  const breakdown = entries
    .map(([t, c]) => `${REACTIONS.find((r) => r.type === t)?.label || t} ${fmt(c)}`)
    .join(' · ');

  return (
    <button
      type="button"
      className="reaction-summary"
      onClick={onClick}
      title={`${breakdown}: click to see who reacted`}
      aria-label={`${breakdown}: view details`}
    >
      <span className="inline-flex -space-x-1">
        {top.map((t) => (
          <span key={t} className="reaction-stack">
            <ReactionIcon type={t} size={19} />
          </span>
        ))}
      </span>
      <span className="reaction-count-text">{fmt(total)}</span>
    </button>
  );
}
