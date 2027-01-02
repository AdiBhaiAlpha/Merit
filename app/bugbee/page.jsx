'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSession, setSession, toSession } from '@/lib/client';
import { createUser, getUsers } from '@/lib/db';

// Dedicated AI QA account ("BugBee"): visiting /bugbee signs the browser
// into the persistent bugbee account stored in Cloudflare D1 and lands on
// the Home Feed — no password, OTP or manual login. This only ever logs
// into the bugbee identity itself; it grants no access to any other
// account and does not weaken the normal Firebase Auth flow. To revoke
// testing access, delete the bugbee user document from D1 (users/bugbee)
// or remove this route.
const SESSION_DAYS = 7;

export default function BugBeePage() {
  const router = useRouter();
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let user = null;
        try {
          const users = await getUsers();
          user = (users || []).find((u) => String(u.username || '').toLowerCase() === 'bugbee') || null;
        } catch {}
        if (!user) {
          try {
            user = await createUser({
              name: 'Bug Tester',
              username: 'bugbee',
              avatar: '',
              bio: 'AI QA testing account',
              accountType: 'ai_tester',
              isBugTester: true,
              friendRequestPermission: 'everyone',
              messagePermission: 'everyone',
              following: [],
              createdAt: Date.now(),
            });
          } catch {}
        }
        if (!alive) return;
        const base = user
          ? toSession(user)
          : { id: 'bugbee', name: 'Bug Tester', username: 'bugbee', avatar: '', email: '', phone: '' };
        setSession({
          ...base,
          name: base.name || 'Bug Tester',
          username: 'bugbee',
          isBugTester: true,
          testerSessionExpiresAt: Date.now() + SESSION_DAYS * 86400000,
        });
        router.replace('/');
        router.refresh();
      } catch (e) {
        if (alive) setError(e?.message || 'Could not start the Bug Tester session. Please retry.');
      }
    })();
    return () => { alive = false; };
  }, [router]);

  return (
    <main className="single-col" aria-label="Bug Tester sign-in">
      <div className="grid min-h-[50vh] place-items-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="text-[28px] font-extrabold italic tracking-tight text-[var(--g700)]">Merit.</span>
          {error ? (
            <>
              <p role="alert" className="text-[14px] font-semibold text-red-600">{error}</p>
              <button type="button" className="primary-btn" onClick={() => window.location.reload()}>Retry</button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-[14px] font-semibold text-[var(--ink3)]" aria-live="polite">
              <span className="cmyk-dots" aria-hidden="true"><i /><i /><i /><i /></span>
              Signing in as Bug Tester…
            </p>
          )}
          {getSession()?.username === 'bugbee' && !error && (
            <button type="button" className="text-[13px] font-semibold text-[var(--g700)] hover:underline" onClick={() => router.replace('/')}>
              Continue to Home Feed
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
