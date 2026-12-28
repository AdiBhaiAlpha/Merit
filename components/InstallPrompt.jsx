'use client';
import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { isNativeApp } from '@/lib/platform/bridge';

// PWA install (replaces the old static Content modal): reacts to the real
// beforeinstallprompt event and also listens for sidebar "Download app" clicks.
export default function InstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isNativeApp()) return undefined;
    const onPrompt = (e) => { e.preventDefault(); setDeferred(e); try { window.dispatchEvent(new Event('deshbook:pwa-ready')); } catch {} };
    const onAsk = () => setOpen(true);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('deshbook:install', onAsk);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('deshbook:install', onAsk);
    };
  }, []);

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      setDeferred(null);
    }
    setOpen(false);
  };

  if (!open) return null;
  return (
    <div className="content-overlay" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="App install guide">
      <div className="content-box" onClick={(e) => e.stopPropagation()}>
        <button className="content-close" onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button>
        <h3>Download the Merit. app</h3>
        {deferred ? (
          <p className="mt-2 text-[14.5px] leading-[1.65] text-[var(--ink2)]">Add Merit. to your home screen with one tap. It opens faster and partly works offline.</p>
        ) : (
          <ol className="mt-2 list-decimal pl-5 text-[14.5px] leading-[1.7] text-[var(--ink2)]">
            <li>Open your browser <b>menu (⋮)</b></li>
            <li>Tap <b>Install app</b> or <b>Add to Home screen</b></li>
            <li>Confirm the install</li>
          </ol>
        )}
        <button className="button mt-4 w-full" onClick={install}><Download size={17} /> OK</button>
      </div>
    </div>
  );
}
