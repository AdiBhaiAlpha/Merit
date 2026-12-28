'use client';
import { useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { getLogs } from '@/lib/db';
import { timeAgo } from '@/lib/client';

const KIND_LABELS = {
  otp_send_requested: 'OTP send requested',
  otp_sent: 'OTP sent',
  otp_send_error: 'OTP sending failed',
  otp_verified: 'Number verified',
  otp_verify_error: 'OTP verification failed',
  google_signup_started: 'Google sign-up started',
  google_signup_verified: 'Google verification succeeded',
  google_signup_mismatch: 'Google account mismatch',
  google_login_success: 'Google login succeeded',
  google_login_error: 'Google login failed',
  signup_complete: 'Sign-up complete',
  signup_error: 'Sign-up error',
};

export default function LogsPage() {
  const [logs, setLogs] = useState(null);
  const [filter, setFilter] = useState('all');
  const [localBuf, setLocalBuf] = useState([]);

  const load = () => {
    getLogs().then(setLogs).catch(() => setLogs([]));
    try { setLocalBuf(JSON.parse(localStorage.getItem('deshbook-log-buffer') || '[]')); } catch {}
  };
  useEffect(load, []);

  const all = [
    ...(logs || []).map((l) => ({ ...l, src: 'server' })),
    ...localBuf.filter((b) => !(logs || []).some((l) => l.kind === b.kind && Math.abs((l.ts || 0) - (b.ts || 0)) < 3000)).map((l) => ({ ...l, src: 'local' })),
  ].sort((a, b) => (b.ts || 0) - (a.ts || 0));

  const kinds = ['all', ...new Set(all.map((l) => l.kind))];
  const visible = all.filter((l) => filter === 'all' || l.kind === filter);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="page-title flex items-center gap-2"><Activity size={24} className="text-[var(--cmyk-c)]" /> System log</h1>
            <p className="page-sub">Firebase Auth/OTP/Google events are recorded here (RTDB: deshbook-v1/logs)</p>
          </div>
          <button type="button" className="chip-btn" onClick={load}><RefreshCw size={15} /> Refresh</button>
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Log filter">
          {kinds.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={`tag-chip ${filter === k ? '!bg-[var(--g700)] !text-white' : ''}`} onClick={() => setFilter(k)}>
              {k === 'all' ? 'All' : (KIND_LABELS[k] || k)}
            </button>
          ))}
        </div>

        {logs === null ? (
          <div className="grid gap-2.5"><div className="skeleton" style={{ minHeight: 60 }} /><div className="skeleton" style={{ minHeight: 60 }} /></div>
        ) : visible.length === 0 ? (
          <section className="glass-card text-center"><p className="font-semibold text-[var(--ink3)]">No logs yet. Sign-up/OTP attempts will appear here.</p></section>
        ) : (
          <div className="glass-card !p-2 grid gap-1">
            {visible.map((l, i) => (
              <div key={l.id || i} className="log-row">
                <span className={`log-kind ${String(l.kind).includes('error') || String(l.kind).includes('mismatch') ? 'is-error' : ''}`}>{KIND_LABELS[l.kind] || l.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-[var(--ink2)]">
                    {[l.phone && `Number: ${l.phone}`, l.email && `Email: ${l.email}`, l.method && `Method: ${l.method}`, l.code && `Code: ${l.code}`, l.message && String(l.message).slice(0, 90)].filter(Boolean).join(' · ') || l.kind}
                  </span>
                  <small className="text-[11.5px] text-[var(--ink3)]">{l.ts ? `${timeAgo(l.ts)} · ${new Date(l.ts).toLocaleString('en-US')}` : ''} · {l.src} · {l.path || ''}</small>
                </span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
