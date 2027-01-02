'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { Download, Smartphone, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { isNativeApp } from '@/lib/platform/bridge';
import { isStandaloneApp } from '@/lib/client';

// Bottom slide-up app promo on the newsfeed: appears once after the user
// scrolls down the feed. Dismissing it (or letting its auto-hide timer run
// out) hides it for 7 days; downloading goes through the same install flow
// as the Settings button. Compact single-row layout (see .app-popup in
// globals.css) so on mobile it reads as a slim bar above the bottom nav
// instead of a full-width slab covering the feed.
const DISMISS_KEY = 'deshbook-app-popup-dismissed';
const AUTO_HIDE_MS = 12000;

function isTyping() {
  const el = document.activeElement;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
}

export default function FeedAppPopup() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (isNativeApp() || isStandaloneApp()) {
      setVisible(false);
      return undefined;
    }
    if (pathname !== '/') { setVisible(false); return undefined; }
    try {
      const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (dismissed && Date.now() - dismissed < 7 * 24 * 3600000) return undefined;
      if (sessionStorage.getItem('deshbook-app-popup-seen')) return undefined;
    } catch {}
    const onScroll = () => {
      if (window.scrollY <= 650) return;
      // Never interrupt someone typing a comment/search/post.
      if (isTyping()) return;
      setVisible(true);
      try { sessionStorage.setItem('deshbook-app-popup-seen', '1'); } catch {}
      window.removeEventListener('scroll', onScroll);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  // While visible: auto-hide if ignored, dismiss on Escape (consistent with
  // the app's other overlays), and get out of the way if the user starts
  // typing somewhere on the page.
  useEffect(() => {
    if (!visible) return undefined;
    const hideTimer = setTimeout(() => {
      setVisible(false);
      try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    }, AUTO_HIDE_MS);
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    const onFocusIn = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) {
        setVisible(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      clearTimeout(hideTimer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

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
      <span className="app-popup-ico" aria-hidden="true"><Smartphone size={22} /></span>
      <div className="app-popup-text">
        <b>Get the Merit app</b>
        <small>Home-screen app with notifications and a faster experience.</small>
      </div>
      <div className="app-popup-actions">
        <button type="button" className="app-popup-close" onClick={close} aria-label="Dismiss app promotion"><X size={18} /></button>
        <button type="button" className="primary-btn app-popup-download" onClick={download}>
          <Download size={15} /> Download
        </button>
      </div>
    </div>,
    document.body
  );
}
