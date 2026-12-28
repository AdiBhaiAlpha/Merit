'use client';
import { useEffect } from 'react';
import { applyPrefsToDOM, loadPrefs } from '@/lib/preferences';

export default function ThemeManager() {
  useEffect(() => {
    const sync = () => applyPrefsToDOM(loadPrefs());
    sync();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMq = () => { if (loadPrefs().theme === 'system') sync(); };
    mq?.addEventListener?.('change', onMq);
    window.addEventListener('deshbook-prefs-changed', sync);
    window.addEventListener('storage', sync);
    return () => {
      mq?.removeEventListener?.('change', onMq);
      window.removeEventListener('deshbook-prefs-changed', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return null;
}
