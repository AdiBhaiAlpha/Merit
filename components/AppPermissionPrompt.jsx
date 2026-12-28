'use client';
import { useEffect, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { getSession, isStandaloneApp } from '@/lib/client';

// Inside the installed app (not a browser tab) we check whether the essential
// notification permission was already decided. If it is still undecided, ask
// once. Website visitors are never bothered with this.
export default function AppPermissionPrompt() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isStandaloneApp() || !getSession()) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    try { if (sessionStorage.getItem('deshbook-perm-dismissed')) return; } catch {}
    const t = setTimeout(() => setOpen(true), 900);
    return () => clearTimeout(t);
  }, []);

  if (!open) return null;

  const done = async (allow) => {
    if (allow) {
      try { await Notification.requestPermission(); } catch {}
    } else {
      try { sessionStorage.setItem('deshbook-perm-dismissed', '1'); } catch {}
    }
    setOpen(false);
  };

  return (
    <div className="content-overlay" role="dialog" aria-modal="true" aria-label="Notification permission">
      <div className="content-box text-center">
        <button type="button" className="content-close" onClick={() => done(false)} aria-label="Close"><X size={18} /></button>
        <div className="perm-icon"><BellRing size={30} /></div>
        <h3>Turn on notifications</h3>
        <p className="mt-2 text-[14.5px] leading-[1.65] text-[var(--ink2)]">
          Allow notifications so you get friends' messages, reactions and comments first.
        </p>
        <button type="button" className="button mt-4 w-full" onClick={() => done(true)}>Allow</button>
        <button type="button" className="mt-2 w-full rounded-[10px] py-2.5 text-[14px] font-bold text-[var(--ink3)] hover:bg-[var(--g100)]" onClick={() => done(false)}>Not now</button>
      </div>
    </div>
  );
}
