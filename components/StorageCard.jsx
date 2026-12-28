'use client';
import { useEffect, useState } from 'react';
import { HardDrive, Trash2 } from 'lucide-react';
import { clearOfflineCache, getOfflineStorageInfo } from '@/lib/offline/db';

function fmtBytes(n) {
  if (!n) return '0 MB';
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function StorageCard() {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState('');
  const load = () => getOfflineStorageInfo().then(setInfo).catch(() => setInfo(null));
  useEffect(() => { load(); }, []);

  const clear = async (kind) => {
    setBusy(kind);
    try { await clearOfflineCache(kind); } finally { setBusy(''); load(); }
  };

  const rows = info ? [
    ['Cached feed posts', `${info.feedPosts || 0} posts`],
    ['Cached messages', `${info.messages || 0} messages · ${info.conversations || 0} conversations`],
    ['Cached reels', `${info.reelCacheEntries || 0} videos · ${fmtBytes(info.reelCacheBytes || 0)}`],
    ['Pending sync actions', `${info.queue || 0}`],
  ] : [];

  return (
    <div className="border-t border-[var(--line)] pt-4">
      <h3 className="text-[15px] font-bold text-[var(--ink)] flex items-center gap-2"><HardDrive size={16} /> Offline storage</h3>
      <p className="mt-1 text-[13px] text-[var(--ink3)]">
        Merit keeps your recent feed, messages and watched reels on this device so they work without internet. Pending actions are never deleted by clearing the cache.
      </p>
      {info ? (
        <div className="mt-2 grid gap-1">
          {rows.map(([label, value]) => (
            <p key={label} className="text-[13px] text-[var(--ink2)] flex items-center justify-between gap-3">
              <span>{label}</span><b className="text-[var(--ink)]">{value}</b>
            </p>
          ))}
        </div>
      ) : <p className="mt-2 text-[13px] text-[var(--ink3)]">Loading storage info…</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="chip-btn" disabled={busy === 'feed'} onClick={() => clear('feed')}><Trash2 size={14} /> Clear feed cache</button>
        <button type="button" className="chip-btn" disabled={busy === 'messages'} onClick={() => clear('messages')}><Trash2 size={14} /> Clear messages cache</button>
        <button type="button" className="chip-btn" disabled={busy === 'reels'} onClick={() => clear('reels')}><Trash2 size={14} /> Clear reels cache</button>
      </div>
    </div>
  );
}
