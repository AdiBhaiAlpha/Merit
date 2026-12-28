'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2, Lock, LogIn, Mail } from 'lucide-react';
import Avatar from './Avatar';
import BrandLogo from './BrandLogo';
import { getUsers } from '@/lib/db';
import { getSession, hashPassword, sanitizeNext, setSession, toSession } from '@/lib/client';
import { logEvent } from '@/lib/logger';
import {
  auth, fbErrorMessage, GoogleAuthProvider, sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, signOutFirebase,
} from '@/lib/auth';

const FEATURES = [
  'Stay connected with friends and family every day',
  'Share photos, moments and thoughts with everyone',
  'Messages, reactions and notifications, all in one place',
];

export default function AuthForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = sanitizeNext(params.get('next'));
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [profileChoices, setProfileChoices] = useState(null);
  const [notice, setNotice] = useState('');

  // Already logged in? Go straight where they were headed.
  useEffect(() => {
    if (getSession()) router.replace(next);
  }, [router, next]);

  const finish = (user) => {
    setSession(toSession(user));
    router.push(next);
    router.refresh();
  };

  const googleLogin = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const email = cred.user.email?.toLowerCase() || '';
      const users = (await getUsers().catch(() => [])) || [];
      const found = users.find((u) => u.email?.toLowerCase() === email);
      if (!found) {
        await signOutFirebase();
        throw new Error('Please sign up first with this Google account.');
      }
      logEvent('google_login_success', { email });
      finish(found);
    } catch (err) {
      setError(err?.message?.startsWith('Please sign up first') ? err.message : fbErrorMessage(err));
      logEvent('google_login_error', { code: err?.code || '', message: err?.message || '' });
    } finally { setBusy(false); }
  };

  const resendVerification = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const cred = await signInWithEmailAndPassword(auth, unverifiedEmail, password);
      await sendEmailVerification(cred.user);
      await signOutFirebase();
      setNotice(`Verification email sent again to ${unverifiedEmail}.`);
      setUnverifiedEmail('');
    } catch (err) { setError(fbErrorMessage(err)); }
    finally { setBusy(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const users = (await getUsers().catch(() => [])) || [];
      const idf = identifier.trim().toLowerCase();
      const phoneDigits = idf.replace(/\D/g, '');
      const found = users.find((u) =>
        u.username?.toLowerCase() === idf ||
        u.email?.toLowerCase() === idf ||
        (phoneDigits && (u.phone || '').replace(/\D/g, '').slice(-11) === phoneDigits.slice(-11))
      );
      if (!found) throw new Error('Account not found. Check your username, email or number and try again.');

      // Gmail accounts authenticate through Firebase Auth (verified email required).
      const gmail = found.email && /@gmail\.com$/i.test(found.email) ? found.email.toLowerCase() : '';
      if (gmail) {
        try {
          const cred = await signInWithEmailAndPassword(auth, gmail, password);
          if (!cred.user.emailVerified) {
            setUnverifiedEmail(gmail);
            await signOutFirebase();
            throw new Error('__UNVERIFIED__');
          }
          const matches = users.filter((u) => u.email?.toLowerCase() === gmail);
          if (matches.length > 1) { setProfileChoices(matches); return; }
          finish(found);
          return;
        } catch (err) {
          if (err.message === '__UNVERIFIED__') {
            setError('Your Gmail address has not been verified yet. Use the button below to resend the verification email, then click the link in it.');
            return;
          }
          if (!['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(err.code)) {
            throw new Error(fbErrorMessage(err));
          }
          // fall through to the legacy RTDB password check below
        }
      }

      if (!found.passwordHash) throw new Error('No password is set for this account. Please sign up again.');
      if ((await hashPassword(password)) !== found.passwordHash) {
        throw new Error('Incorrect password. Please try again.');
      }
      finish(found);
    } catch (err) {
      setError(err.message || 'Could not log in. Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <div className="auth-split glass-card">
      {/* Brand panel */}
      <aside className="auth-brand">
        <div className="cmyk-dots" aria-hidden="true"><i /><i /><i /><i /></div>
        <div className="mt-3"><BrandLogo /></div>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/85">Connecting people with people.</p>
        <ul className="mt-6 grid gap-3.5">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-start gap-2.5 text-[14px] font-semibold text-white/92">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20"><Check size={13} strokeWidth={3} /></span>
              {f}
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-8">
          <p className="text-[12.5px] font-semibold text-white/75">Connecting people with people.</p>
        </div>
      </aside>

      {/* Login form */}
      <div className="auth-form-side">
        <h1 className="text-[24px] font-extrabold text-[var(--g900)]">Welcome back</h1>
        <p className="mt-1 text-[14px] text-[var(--ink3)]">Log in to open your account.</p>

        <form onSubmit={submit} className="mt-6 grid gap-4">
          <label className="field-label">
            <span className="flex items-center gap-1.5"><Mail size={15} className="text-[var(--g700)]" /> Username, email or mobile number</span>
            <input className="field-input" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required placeholder="e.g. your_name · you@mail.com · 01…" autoComplete="username" />
          </label>
          <label className="field-label">
            <span className="flex items-center gap-1.5"><Lock size={15} className="text-[var(--g700)]" /> Password</span>
            <span className="relative block">
              <input
                className="field-input pr-12!"
                type={showPw ? 'text' : 'password'}
                value={password} onChange={(e) => setPassword(e.target.value)}
                required minLength={4} placeholder="Your password" autoComplete="current-password"
              />
              <button type="button" className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-[var(--color-gray)] hover:text-[var(--g700)]" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>
                {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </span>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="form-ok" role="status">{notice}</p>}
          {unverifiedEmail && (
            <button type="button" className="chip-btn justify-center w-full" onClick={resendVerification} disabled={busy}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Sending...</> : <>Resend verification email</>}
            </button>
          )}
          <button type="submit" className="primary-btn w-full !py-3 text-[15px]" disabled={busy}>
            {busy ? <><Loader2 size={18} className="animate-spin" /> Logging in...</> : <><LogIn size={18} /> Log in</>}
          </button>
        </form>


        {profileChoices && (
          <div className="mt-4" role="group" aria-label="Choose an account">
            <p className="mb-2 text-[13.5px] font-bold text-[var(--ink2)]">Multiple accounts exist for this Gmail, which one do you want to open?</p>
            <div className="grid gap-2">
              {profileChoices.map((acc) => (
                <button key={acc.id || acc.username} type="button" className="choice-account-row text-left" onClick={() => { setProfileChoices(null); finish(acc); }}>
                  <Avatar name={acc.name} src={acc.avatar} size={44} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-[15px] text-[var(--ink)]">{acc.name}</b>
                    <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{acc.username}, account created with this Gmail</small>
                  </span>
                </button>
              ))}
            </div>
            <button type="button" className="skip-link mt-2" onClick={() => { signOutFirebase(); setProfileChoices(null); }}>Cancel</button>
          </div>
        )}

        <p className="mt-5 text-center text-[13.5px] text-[var(--ink3)]">
          New user?{' '}
          <Link href={next !== '/' ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="font-bold text-[var(--g700)] hover:text-[var(--cmyk-m)]">Create an account</Link>
        </p>
      </div>
    </div>
  );
}
