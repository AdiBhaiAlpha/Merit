'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { InfinityLoader } from './loaders';

// Global pull-to-refresh for touch layouts (feed has its own PTR, skipped).
// Activates only from scroll top, never inside inputs/modals/carousels or
// nested scrollers that can still scroll. Refetches via router.refresh()
// plus a 'merit:pull-refresh' event pages can use to refetch client data.
export default function PullToRefresh({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(null);
  const pullRef = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    if (pathname === '/') return undefined;
    const guarded = (target) =>
      target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], .content-overlay, .edit-profile-overlay, .media-lightbox, .feed-people-row, .fb-stories, .profile-nav, .composer, [data-norefresh]');
    const nestedCanScroll = (target) => {
      let el = target;
      while (el && el !== document.body) {
        if (el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
        el = el.parentElement;
      }
      return false;
    };
    const onStart = (e) => {
      if (busy.current || window.scrollY > 0) return;
      if (guarded(e.target) || nestedCanScroll(e.target)) return;
      startY.current = e.touches?.[0]?.clientY ?? null;
    };
    const onMove = (e) => {
      if (startY.current === null || busy.current) return;
      const dy = (e.touches?.[0]?.clientY ?? 0) - startY.current;
      if (dy <= 0) { pullRef.current = 0; setPull(0); return; }
      pullRef.current = dy;
      setPull(dy);
      if (dy > 10) e.preventDefault();
    };
    const onEnd = () => {
      const should = pullRef.current > 80 && !busy.current;
      startY.current = null;
      pullRef.current = 0;
      setPull(0);
      if (!should) return;
      busy.current = true;
      setRefreshing(true);
      try { window.dispatchEvent(new Event('merit:pull-refresh')); } catch {}
      router.refresh();
      setTimeout(() => { busy.current = false; setRefreshing(false); }, 700);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [pathname, router]);

  return (
    <>
      {(pull > 4 || refreshing) && (
        <div
          className="ptr-strip"
          role="status"
          aria-label="Refreshing"
          style={{
            opacity: refreshing ? 1 : Math.min(1, pull / 60),
            transform: `translateY(${refreshing ? 0 : Math.min(pull - 4, 36)}px)`,
          }}
        >
          <InfinityLoader size={180} />
        </div>
      )}
      {children}
    </>
  );
}
