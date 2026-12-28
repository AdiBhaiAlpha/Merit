import { recordLog } from './db';

// Central event log: mirrors to console, a localStorage ring buffer, and
// Firebase RTDB under deshbook-v1/logs (viewable at /logs). Phone numbers
// are masked to the last 4 digits before anything is stored.
export function maskPhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  return d ? `•••${d.slice(-4)}` : '';
}

export function logEvent(kind, meta = {}) {
  const entry = {
    kind,
    path: typeof window !== 'undefined' ? window.location.pathname : '',
    ua: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : '',
    ...meta,
  };
  try { console.info('[deshbook-log]', kind, meta); } catch {}
  try {
    const buf = JSON.parse(localStorage.getItem('deshbook-log-buffer') || '[]');
    buf.unshift({ ...entry, ts: Date.now() });
    localStorage.setItem('deshbook-log-buffer', JSON.stringify(buf.slice(0, 50)));
  } catch {}
  recordLog(entry);
  return entry;
}
