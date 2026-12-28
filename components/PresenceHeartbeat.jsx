'use client';
import { useEffect } from 'react';
import { patchPresence } from '@/lib/db';
import { useSession } from '@/lib/client';
import { usePrefs } from '@/lib/preferences';

// Keeps presence/{username} truthful in Firebase RTDB while honoring
// the user's Privacy setting (showOnlineStatus).
export default function PresenceHeartbeat() {
  const session = useSession();
  const prefs = usePrefs();
  const username = session?.username;
  const allowOnline = prefs.showOnlineStatus !== false;

  useEffect(() => {
    if (!username) return;
    let sid = null;
    try {
      sid = sessionStorage.getItem('deshbook-presence-session');
      if (!sid) {
        sid = `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem('deshbook-presence-session', sid);
      }
    } catch { sid = `s-${Date.now()}`; }

    const beat = (online) =>
      patchPresence(username, { online: allowOnline ? online : false, lastSeen: Date.now(), sessionId: sid }, { keepalive: !online });

    beat(allowOnline);
    if (!allowOnline) return () => {};
    const iv = setInterval(() => { if (document.visibilityState === 'visible') beat(true); }, 20000);
    const onVis = () => beat(document.visibilityState === 'visible');
    const onUnload = () => beat(false);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      beat(false);
    };
  }, [username, allowOnline]);

  return null;
}
