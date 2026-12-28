'use client';
import { useEffect, useRef } from 'react';
import { useSession } from '@/lib/client';
import { processQueue } from '@/lib/offline/queue';
import { clearOfflineForUser } from '@/lib/offline/db';

// Mounted in the root layout: drains the offline action queue on load and
// whenever connectivity returns; purges one user's cached data when the
// signed-in account changes or logs out (cache isolation per account).
export default function OfflineSync() {
  const session = useSession();
  const prevUid = useRef('');

  useEffect(() => {
    processQueue().catch(() => {});
    const onOnline = () => processQueue().catch(() => {});
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  useEffect(() => {
    const uid = session?.id || session?.username || '';
    if (prevUid.current && prevUid.current !== uid) {
      clearOfflineForUser(prevUid.current).catch(() => {});
    }
    prevUid.current = uid;
  }, [session?.id, session?.username]);

  return null;
}
