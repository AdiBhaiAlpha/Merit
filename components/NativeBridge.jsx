'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';
import { getNativeBridge } from '@/lib/platform/bridge';

// Connects the bundled website to the native Android shell (MeritNative JS bridge).
// Syncs logged-in account, notification preferences, and theme color so Android's
// background sync service and FCM push handler deliver Facebook Lite / Messenger-style
// notifications for reactions, comments, replies, shares, mentions, and inbox messages.
export default function NativeBridge() {
  const session = useSession();
  const prefs = usePrefs();
  const router = useRouter();

  // Register deep-link handler called when user taps a native Android notification.
  useEffect(() => {
    window.__deshbookNavigate = (path) => {
      if (typeof path === 'string' && path.startsWith('/')) {
        router.push(path);
      }
    };
    return () => { delete window.__deshbookNavigate; };
  }, [router]);

  // Sync user identity + Firebase RTDB URL to native background sync service.
  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    try {
      if (session?.username) {
        const dbUrl = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || 'https://shipu-ai-default-rtdb.firebaseio.com').replace(/\/$/, '');
        bridge.syncSession?.(
          JSON.stringify({
            id: session.id || '',
            username: session.username,
            name: session.name || session.username,
            dbUrl,
            notifPrefs: prefs.notifPrefs || {},
          }),
        );
      } else {
        bridge.clearSession?.();
      }
    } catch {}
  }, [session?.id, session?.username, session?.name, prefs.notifPrefs]);

  // Sync Android status bar color with active theme (light green / dark).
  useEffect(() => {
    const bridge = getNativeBridge();
    if (!bridge) return;
    try {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      bridge.setTheme?.(dark ? 'dark' : 'light');
    } catch {}
  }, [prefs.theme]);

  return null;
}
