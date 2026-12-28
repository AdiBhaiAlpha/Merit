'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { Download, Smartphone, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { isNativeApp } from '@/lib/platform/bridge';

// Bottom slide-up app promo on the newsfeed: appears once after the user
// scrolls down the feed. Dismissing it hides it for 7 days; downloading goes
// through the same install flow as the Settings button.
const DISMISS_KEY = 'deshbook-app-popup-dismissed';

export default function FeedAppPopup() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (isNativeApp()) {
      setVisible(false);
      return;
    }
    if (pathname !== '/') { setVisible(false); return; }
    try {
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissed && Date.now() - dismissed < 7 * 24 * 3600000) return;
      if (sessionStorage.getItem('deshbook-app-popup-seen')) return;
    } catch {}
    const onScroll = () => {
      if (window.scrollY > 650) {
        setVisible(true);
        try { sessionStorage.setItem('deshbook-app-popup-seen', '1'); } catch {}
        window.removeEventListener('scroll', onScroll);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  const close = () => {
    setVisible(false);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
  };

  const download = () => {
    router.push('/get-app');
    close();
  };

  if (!visible) return null;

  return createPortal(
    <div className="app-popup" role="complementary" aria-label="App download promotion">
      <button type="button" className="app-popup-close" onClick={close} aria-label="Close"><X size={16} /></button>
      <span className="app-popup-ico"><Smartphone size={24} /></span>
      <div className="min-w-0 flex-1">
        <b className="block text-[14.5px] text-[var(--g900)]">Get the Merit app</b>
        <small className="block text-[12.5px] leading-snug text-[var(--ink3)]">Open it from your home screen with one tap, and get notifications and a faster experience.</small>
      </div>
      <button type="button" className="primary-btn !px-4 !py-2.5 text-[13px] shrink-0" onClick={download}>
        <Download size={15} /> Download
      </button>
    </div>,
    document.body
  );
}
