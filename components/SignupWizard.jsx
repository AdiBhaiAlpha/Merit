'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft, ArrowRight, BellRing, Cake, Camera, Check, Eye, EyeOff, Image as ImageIcon,
  Loader2, Lock, Mail, MailCheck, MessageSquareText, Phone, RotateCcw, ShieldCheck, Smartphone, UserRound, X,
} from 'lucide-react';
import {
  fbErrorMessage, getCurrentFirebaseUser, GoogleAuthProvider, resetPhoneVerifier,
  sendPhoneOtp, signInWithPopup, signOutFirebase, updatePassword,
} from '@/lib/auth';
import { logEvent, maskPhone } from '@/lib/logger';
import Avatar from './Avatar';
import { createUser, getUsers, patchUser } from '@/lib/db';
import { getSession, hashPassword, isStandaloneApp, sanitizeNext, setSession, toSession, uploadImage } from '@/lib/client';

const MONTHS_BN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STEP_LABELS = ['Personal details', 'Contact', 'Password', 'Photo'];
const COUNTRIES = [
  { code: 'BD', name: 'Bangladesh', dial: '+880' },
  { code: 'IN', name: 'India', dial: '+91' },
  { code: 'PK', name: 'Pakistan', dial: '+92' },
  { code: 'NP', name: 'Nepal', dial: '+977' },
  { code: 'LK', name: 'Sri Lanka', dial: '+94' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966' },
  { code: 'MY', name: 'Malaysia', dial: '+60' },
  { code: 'SG', name: 'Singapore', dial: '+65' },
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'US', name: 'United States', dial: '+1' },
  { code: 'JP', name: 'Japan', dial: '+81' },
  { code: 'AU', name: 'Australia', dial: '+61' },
  { code: 'KR', name: 'South Korea', dial: '+82' },
];
const GENDERS = [
  { value: 'female', label: 'Female', symbol: 'female' },
  { value: 'male', label: 'Male', symbol: 'male' },
  { value: 'custom', label: 'Custom', symbol: 'custom' },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.4A7.2 7.2 0 0 1 5 12c0-.8.1-1.6.4-2.4V6.5H1.3a12 12 0 0 0 0 11l4.1-3.1z" />
      <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l2.7-2.6A11.9 11.9 0 0 0 12 0 12 12 0 0 0 1.3 6.5l4.1 3.1C6.3 6.8 8.9 4.7 12 4.7z" />
    </svg>
  );
}

function GenderSymbol({ kind }) {
  if (kind === 'male') return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="10" cy="14" r="5" /><path d="M13.5 10.5 19 5M15 5h4v4" /></svg>
  );
  if (kind === 'female') return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="8" r="5" /><path d="M12 13v8M8.5 18h7" /></svg>
  );
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 8V4M12 20v-4M8 12H4M20 12h-4M9.2 9.2 6.3 6.3M17.7 17.7l-2.9-2.9M14.8 9.2l2.9-2.9M6.3 17.7l2.9-2.9" /></svg>
  );
}

const passwordScore = (pw) => {
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4);
};

export default function SignupWizard() {
  const router = useRouter();
  const params = useSearchParams();
  const next = sanitizeNext(params.get('next'));

  const [step, setStep] = useState(0);
  const [existing, setExisting] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [dobDay, setDobDay] = useState('');
  const [dobMonth, setDobMonth] = useState('');
  const [dobYear, setDobYear] = useState('');
  const [gender, setGender] = useState('');

  const [contactType, setContactType] = useState('email');
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [contact, setContact] = useState('');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [avatar, setAvatar] = useState('');
  const [cover, setCover] = useState('');
  const [uploading, setUploading] = useState('');
  const [notice, setNotice] = useState('');
  // Phone OTP state
  const [otpStage, setOtpStage] = useState('enter'); // enter | code | verified
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [googleVerifiedEmail, setGoogleVerifiedEmail] = useState('');
  const [choiceAccounts, setChoiceAccounts] = useState([]);
  const [choiceContext, setChoiceContext] = useState(null); // {fbUid, extra}
  const confirmationRef = useRef(null);

  useEffect(() => {
    if (getSession()) router.replace(next);
    getUsers().then((remote) => setExisting(remote || [])).catch(() => setExisting([]));
  }, [router, next]);

  const years = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 101 }, (_, i) => y - i);
  }, []);

  const fail = (msg) => { setError(msg); return false; };

  const validateStep = (s) => {
    setError('');
    if (s === 0) {
      if (name.trim().length < 2) return fail('Please enter your full name.');
      const u = username.trim().toLowerCase();
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(u)) return fail('Username must be 3-20 characters. Use English letters, numbers or _. ');
      if (existing.some((x) => x.username?.toLowerCase() === u)) return fail('This username is already taken. Try another one.');
      if (!dobDay || !dobMonth || !dobYear) return fail('Please choose your full date of birth: day, month and year.');
      const dob = new Date(Number(dobYear), Number(dobMonth) - 1, Number(dobDay));
      const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
      if (age < 13) return fail('You must be at least 13 years old to use Merit.');
      if (age > 120) return fail('Please check your date of birth.');
      if (!gender) return fail('Please select a gender.');
    }
    if (s === 1) {
      const v = contact.trim();
      if (contactType === 'email') {
        if (!/^[a-z0-9._%+-]+@gmail\.com$/i.test(v)) return fail('Only @gmail.com addresses can be used to sign up, or verify a number from the Mobile number tab.');
      } else {
        const e164 = phoneE164();
        if (!validNational()) return fail(`Please enter a valid ${country.name} number (the part after ${country.dial}).`);
        if (!verifiedPhone || verifiedPhone !== e164) return fail('Please verify this mobile number with an SMS code first.');
      }
    }
    if (s === 2) {
      if (password.length < 6) return fail('Password must be at least 6 characters.');
      if (password !== confirm) return fail('The two passwords do not match. Please try again.');
    }
    return true;
  };

  const goNext = () => { if (validateStep(step)) { setStep((s) => Math.min(s + 1, 3)); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
  const goBack = () => { setError(''); setStep((s) => Math.max(s - 1, 0)); };

  const nationalDigits = () => {
    let d = contact.replace(/\D/g, '');
    const dialDigits = country.dial.replace(/\D/g, '');
    if (d.startsWith(dialDigits) && d.length > dialDigits.length + 6) d = d.slice(dialDigits.length);
    if (d.startsWith('0')) d = d.slice(1);
    return d;
  };
  const phoneE164 = () => country.dial + nationalDigits();
  const validNational = () => {
    const d = nationalDigits();
    if (country.code === 'BD') return /^1[3-9]\d{8}$/.test(d);
    return /^\d{7,12}$/.test(d);
  };

  const onEmailChange = (e) => setContact(e.target.value);

  const switchContactType = (type) => {
    if (type === contactType) return;
    setContactType(type);
    setContact('');
    setError(''); setNotice('');
    if (type === 'phone') { setVerifiedPhone(''); setOtpStage('enter'); setOtpCode(''); }
    else setGoogleVerifiedEmail('');
  };

  const onContactChange = (e) => {
    setContact(e.target.value.replace(/[^\d\s+]/g, ''));
    if (contactType === 'phone' && verifiedPhone) { setVerifiedPhone(''); setOtpStage('enter'); setOtpCode(''); setNotice(''); }
  };

  const sendOtp = async () => {
    setError(''); setNotice('');
    if (!validNational()) return fail(`Please enter a valid ${country.name} number. Enter the part after ${country.dial} (without the leading 0).`);
    const e164 = phoneE164();
    setOtpBusy(true);
    logEvent('otp_send_requested', { phone: maskPhone(e164), country: country.code });
    try {
      confirmationRef.current = await sendPhoneOtp(e164, 'recaptcha-container');
      setOtpStage('code');
      setNotice(`SMS code sent to ${e164}.`);
      logEvent('otp_sent', { phone: maskPhone(e164), country: country.code });
    } catch (err) {
      setError(fbErrorMessage(err));
      logEvent('otp_send_error', { phone: maskPhone(e164), code: err?.code || '', message: err?.message || '' });
      resetPhoneVerifier();
    } finally { setOtpBusy(false); }
  };

  const verifyOtp = async () => {
    setError(''); setNotice('');
    if (!/^\d{6}$/.test(otpCode.trim())) return fail('Please enter the 6-digit code from the SMS.');
    if (!confirmationRef.current) return fail('Please request a code first.');
    setOtpBusy(true);
    try {
      const result = await confirmationRef.current.confirm(otpCode.trim());
      setVerifiedPhone(result.user.phoneNumber || phoneE164());
      setOtpStage('verified');
      setNotice('Mobile number verified.');
      logEvent('otp_verified', { phone: maskPhone(result.user.phoneNumber || phoneE164()) });
    } catch (err) {
      setError(fbErrorMessage(err));
      logEvent('otp_verify_error', { code: err?.code || '', message: err?.message || '' });
    } finally { setOtpBusy(false); }
  };

  const handlePhoto = async (file, kind) => {
    if (!file) return;
    setUploading(kind); setError('');
    try {
      const url = await uploadImage(file, { maxDimension: kind === 'avatar' ? 512 : 1920 });
      if (kind === 'avatar') setAvatar(url); else setCover(url);
    } catch (err) { setError(err.message || 'Image upload failed.'); }
    finally { setUploading(''); }
  };

  const destination = () => next;

  // "or, choose your gmail address": open the Google account picker directly.
  // The picked account IS the verification, no typing needed.
  const pickGoogleAccount = async () => {
    setError(''); setNotice(''); setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(null, provider);
      const email = (cred.user.email || '').toLowerCase();
      if (!/@gmail\.com$/.test(email)) {
        await signOutFirebase();
        throw new Error('Please choose a Gmail account (@gmail.com) only. Other Google accounts are not accepted.');
      }
      setContact(email);
      setGoogleVerifiedEmail(email);
      setNotice(`Gmail verified: ${email}`);
      logEvent('google_picked', { email });
    } catch (err) {
      setError(err?.message?.startsWith('Only Gmail') ? err.message : fbErrorMessage(err));
      logEvent('google_pick_error', { code: err?.code || '', message: err?.message || '' });
    } finally { setBusy(false); }
  };

  const enterApp = (profile) => {
    setSession(toSession(profile));
    if (isStandaloneApp() && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      setStep(5);
      return;
    }
    router.replace(destination());
    router.refresh();
  };

  const completeSignup = async (fbUid, extra, opts = {}) => {
    const user = {
      name: name.trim(),
      username: username.trim().toLowerCase(),
      email: '',
      phone: '',
      dob: `${dobYear}-${String(dobMonth).padStart(2, '0')}-${String(dobDay).padStart(2, '0')}`,
      gender,
      passwordHash: await hashPassword(password),
      firebaseUid: fbUid || '',
      avatar, cover, bio: '',
      createdAt: Date.now(),
      ...extra,
    };
    const fresh = await getUsers().catch(() => []);
    const existingProfile = opts.forceNew ? null : [...fresh, ...existing].find((x) =>
      (extra.email && x.email?.toLowerCase() === extra.email.toLowerCase()) ||
      (extra.phone && (x.phone || '').replace(/\D/g, '').slice(-10) === String(extra.phone).replace(/\D/g, '').slice(-10)));
    let saved;
    if (existingProfile) {
      saved = existingProfile;
      if (!saved.firebaseUid && fbUid) patchUser(saved.id, { firebaseUid: fbUid }).catch(() => {});
    } else {
      saved = await createUser(user).catch(() => ({ id: `u-${Date.now()}`, ...user }));
    }
    logEvent('signup_complete', { method: extra.authProvider || (extra.phone ? 'phone' : 'email'), username: saved.username });
    enterApp(saved);
  };

  const findExistingByContact = async (extra) => {
    const fresh = await getUsers().catch(() => []);
    const seen = new Set();
    return [...fresh, ...existing].filter((x) => {
      if (!x.username || seen.has(x.username.toLowerCase())) { seen.add((x.username||'').toLowerCase()); return false; }
      seen.add(x.username.toLowerCase());
      return (extra.email && x.email?.toLowerCase() === extra.email.toLowerCase()) ||
             (extra.phone && (x.phone || '').replace(/\D/g, '').slice(-10) === String(extra.phone).replace(/\D/g, '').slice(-10));
    });
  };

  const pickExistingAccount = (profile) => {
    logEvent('existing_account_chosen', { username: profile.username });
    enterApp(profile);
  };

  const createNewAccountFromChoice = async () => {
    if (!choiceContext) return;
    setBusy(true); setError('');
    try {
      await completeSignup(choiceContext.fbUid, choiceContext.extra, { forceNew: true });
    } catch (err) {
      setError(fbErrorMessage(err));
    } finally { setBusy(false); }
  };

  const useDifferentContact = async () => {
    await signOutFirebase();
    setGoogleVerifiedEmail('');
    setChoiceAccounts([]); setChoiceContext(null);
    setError(''); setNotice('');
    setStep(1);
  };

  const finish = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (contactType === 'email') {
        // Sign in with Google: the user must pick the exact Gmail they typed.
        // Google itself verifies ownership of that mailbox, no link to click.
        const gmail = contact.trim().toLowerCase();
        logEvent('google_signup_started', { emailDomain: 'gmail.com' });
        let gu = await getCurrentFirebaseUser().catch(() => null);
        const alreadyPicked = gu && gu.email?.toLowerCase() === gmail && googleVerifiedEmail === gmail;
        if (!alreadyPicked) {
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ login_hint: gmail, prompt: 'select_account' });
          const cred = await signInWithPopup(null, provider);
          gu = cred.user;
          if (!gu.email || gu.email.toLowerCase() !== gmail) {
            await signOutFirebase();
            logEvent('google_signup_mismatch', { expected: gmail, got: gu.email || '' });
            throw new Error(`You signed in with ${gu.email || 'another account'}. Please choose the ${gmail} account you entered earlier.`);
          }
        }
        logEvent('google_signup_verified', { email: gmail });
        try { await updatePassword(gu, password); } catch {}
        const extra = { email: gmail, phone: '', emailVerified: true, phoneVerified: false, authProvider: 'google' };
        const matches = await findExistingByContact(extra);
        if (matches.length) {
          setChoiceAccounts(matches);
          setChoiceContext({ fbUid: gu.uid, extra });
          setStep(4);
          return;
        }
        await completeSignup(gu.uid, extra);
        return;
      }
      // Phone: Firebase user already exists from OTP sign-in; give it the password.
      const fbUser = await getCurrentFirebaseUser().catch(() => null);
      if (!fbUser) throw new Error('Mobile verification is not complete. Go back a step and verify with the SMS code.');
      await updatePassword(fbUser, password);
      const extra = { email: '', phone: verifiedPhone, phoneVerified: true, emailVerified: false };
      const matches = await findExistingByContact(extra);
      if (matches.length) {
        setChoiceAccounts(matches);
        setChoiceContext({ fbUid: fbUser.uid, extra });
        setStep(4);
        return;
      }
      await completeSignup(fbUser.uid, extra);
    } catch (err) {
      const msg = err?.message?.startsWith('You signed in') ? err.message : fbErrorMessage(err);
      setError(msg);
      logEvent('signup_error', { method: contactType, code: err?.code || '', message: err?.message || '' });
    } finally { setBusy(false); }
  };

  const grantPermission = async () => {
    try { await Notification.requestPermission(); } catch {}
    router.replace(destination());
    router.refresh();
  };

  const score = passwordScore(password);
  const scoreLabel = ['', 'Very weak', 'Weak', 'Medium', 'Strong'][score] || '';

  const progressPct = Math.round(((Math.min(step, 3) + 1) / 4) * 100);

  return (
    <section className="signup-card glass-card" aria-label="Sign up">
      <div className="text-center">
        <h1 className="text-[26px] font-extrabold text-[var(--g900)]">Join Merit<span className="text-[var(--cmyk-m)]">.</span></h1>
        <p className="mt-1 text-[13.5px] text-[var(--ink3)]">Create your account in a few steps. Step {Math.min(step, 3) + 1} / 4</p>
      </div>

      {/* Progress */}
      <div className="wizard-progress" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`wizard-seg ${step > i ? 'is-done' : step === i ? 'is-current' : ''}`}>
            {step > i ? <Check size={13} strokeWidth={3.2} /> : i + 1}
          </span>
        ))}
        <span className="wizard-bar"><i style={{ width: `${progressPct}%` }} /></span>
      </div>
      <p className="wizard-step-label">{step === 4 ? 'Choose an account' : step === 5 ? 'App setup' : STEP_LABELS[Math.min(step, 3)]}</p>

      {error && <p className="form-error mb-4" role="alert">{error}</p>}
      {notice && <p className="form-ok mb-4" role="status">{notice}</p>}

      {/* ---------- Step 1: name, DOB, gender ---------- */}
      {step === 0 && (
        <div className="wizard-step" key="s0">
          <label className="field-label">Your name
            <input className="field-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chitron Bhattacharjee" autoComplete="name" maxLength={50} />
          </label>
          <label className="field-label mt-4">Username <span className="font-normal text-[var(--ink3)]">(your profile link: merit.app/{username.trim().toLowerCase() || '…'})</span>
            <span className="relative block">
              <input className="field-input pr-10!" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="e.g. your_name" autoComplete="username" maxLength={20} />
              {username.trim().length >= 3 && (
                existing.some((x) => x.username?.toLowerCase() === username.trim().toLowerCase())
                  ? <X size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--cmyk-m)]" aria-label="Taken" />
                  : <Check size={18} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--g600)]" aria-label="Available" />
              )}
            </span>
          </label>

          <fieldset className="mt-4">
            <legend className="field-label !mb-0"><span className="flex items-center gap-1.5"><Cake size={15} className="text-[var(--g700)]" /> Date of birth</span></legend>
            <div className="dob-row mt-1.5">
              <select className="field-input" value={dobDay} onChange={(e) => setDobDay(e.target.value)} aria-label="Day of birth">
                <option value="">Day</option>
                {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
              </select>
              <select className="field-input" value={dobMonth} onChange={(e) => setDobMonth(e.target.value)} aria-label="Month of birth">
                <option value="">Month</option>
                {MONTHS_BN.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
              <select className="field-input" value={dobYear} onChange={(e) => setDobYear(e.target.value)} aria-label="Year of birth">
                <option value="">Year</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </fieldset>

          <fieldset className="mt-4">
            <legend className="field-label !mb-0"><span className="flex items-center gap-1.5"><UserRound size={15} className="text-[var(--g700)]" /> Gender</span></legend>
            <div className="gender-grid mt-1.5" role="radiogroup" aria-label="Choose your gender">
              {GENDERS.map((g) => (
                <button
                  key={g.value} type="button" role="radio" aria-checked={gender === g.value}
                  className={`gender-card ${gender === g.value ? 'is-selected' : ''}`}
                  onClick={() => setGender(g.value)}
                >
                  <GenderSymbol kind={g.symbol} /> {g.label}
                  {gender === g.value && <span className="gender-check"><Check size={13} strokeWidth={3.2} /></span>}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      {/* ---------- Step 2: email / phone ---------- */}
      {step === 1 && (
        <div className="wizard-step" key="s1">
          <div className="contact-toggle" role="tablist" aria-label="Contact method">
            <button type="button" role="tab" aria-selected={contactType === 'email'} className={contactType === 'email' ? 'is-active' : ''} onClick={() => switchContactType('email')}>
              <Mail size={16} /> Email
            </button>
            <button type="button" role="tab" aria-selected={contactType === 'phone'} className={contactType === 'phone' ? 'is-active' : ''} onClick={() => switchContactType('phone')}>
              <Phone size={16} /> Mobile number
            </button>
          </div>
          {contactType === 'email' ? (
            <label className="field-label mt-4">
              Gmail address
              <input
                className="field-input"
                type="email" inputMode="email"
                value={contact} onChange={onEmailChange}
                placeholder="you@gmail.com"
                autoComplete="email"
              />
            </label>
          ) : (
            <label className="field-label mt-4">
              Mobile number
              <span className="phone-row">
                <select
                  className="field-input country-select"
                  value={country.code}
                  onChange={(e) => { setCountry(COUNTRIES.find((c) => c.code === e.target.value) || COUNTRIES[0]); setVerifiedPhone(''); setOtpStage('enter'); setOtpCode(''); setNotice(''); }}
                  aria-label="Choose your country"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.name} {c.dial}</option>
                  ))}
                </select>
                <input
                  className="field-input flex-1 min-w-0"
                  type="tel" inputMode="tel"
                  value={contact} onChange={onContactChange}
                  placeholder={country.code === 'BD' ? '13XXXXXXXX (without the leading 0)' : 'Enter your number'}
                  autoComplete="tel-national"
                />
              </span>
            </label>
          )}

          {contactType === 'email' && (
            <p className="mt-2.5 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-[var(--ink3)]">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[var(--g600)]" />
              <span>Only <b>@gmail.com</b> addresses are accepted. In the final step you must choose the same Gmail account to verify. Choosing a different account will not be accepted.</span>
            </p>
          )}

          {contactType === 'email' && (
            <>
              <div className="auth-divider" aria-hidden="true"><span>or</span></div>
              <button type="button" className="google-btn" onClick={pickGoogleAccount} disabled={busy}>
                <GoogleIcon /> Choose your Gmail account
              </button>
              {googleVerifiedEmail && (
                <p className="verify-ok mt-3" role="status">
                  <Check size={17} strokeWidth={3} /> Gmail verified: {googleVerifiedEmail}
                  <button type="button" className="skip-link ml-2" onClick={async () => { await signOutFirebase(); setGoogleVerifiedEmail(''); setContact(''); setNotice(''); }}>Change</button>
                </p>
              )}
            </>
          )}

          {contactType === 'phone' && (
            <div className="otp-box">
              <div id="recaptcha-container" className="recaptcha-hidden" aria-hidden="true" />
              {otpStage === 'enter' && (
                <>
                  <button type="button" className="chip-btn justify-center w-full" onClick={sendOtp} disabled={otpBusy}>
                    {otpBusy ? <><Loader2 size={16} className="animate-spin" /> Sending code...</> : <><MessageSquareText size={16} /> Send SMS code</>}
                  </button>
                  <p className="otp-hint">A 6-digit code will be sent to your {country.dial} number via Firebase Phone Auth. Standard SMS rates may apply. No captcha to complete. Firebase verifies in the background.</p>
                </>
              )}
              {otpStage === 'code' && (
                <>
                  <label className="field-label">SMS code
                    <input
                      className="field-input otp-input"
                      inputMode="numeric" autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••" maxLength={6} aria-label="6-digit SMS code"
                    />
                  </label>
                  <button type="button" className="primary-btn w-full mt-3" onClick={verifyOtp} disabled={otpBusy || otpCode.length !== 6}>
                    {otpBusy ? <><Loader2 size={16} className="animate-spin" /> Verifying...</> : <><Check size={16} strokeWidth={2.6} /> Verify code</>}
                  </button>
                  <button type="button" className="skip-link mt-2" onClick={sendOtp} disabled={otpBusy}>
                    <RotateCcw size={14} /> Resend a new code
                  </button>
                </>
              )}
              {otpStage === 'verified' && (
                <p className="verify-ok" role="status">
                  <Check size={17} strokeWidth={3} /> Number verified: {verifiedPhone}
                  <button type="button" className="skip-link ml-2" onClick={() => { setVerifiedPhone(''); setOtpStage('enter'); setOtpCode(''); setNotice(''); }}>Change number</button>
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- Step 3: password ---------- */}
      {step === 2 && (
        <div className="wizard-step" key="s2">
          <label className="field-label">New password
            <span className="relative block">
              <input className="field-input pr-12!" type={showPw ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" />
              <button type="button" className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-[var(--color-gray)] hover:text-[var(--g700)]" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw}>
                {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </span>
          </label>
          {password && (
            <div className="mt-2.5">
              <div className="pw-strength" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => <span key={i} className={i < score ? `on s${i}` : ''} />)}
              </div>
              <p className="mt-1.5 text-[12.5px] font-semibold text-[var(--ink3)]">Password strength: <span className="text-[var(--g800)]">{scoreLabel}</span>. Mix uppercase and lowercase letters, numbers and symbols for a stronger password.</p>
            </div>
          )}
          <label className="field-label mt-4">Enter password again
            <input className="field-input" type={showPw ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Enter the same password again" autoComplete="new-password" />
          </label>
          <p className="mt-3 flex items-start gap-1.5 text-[12.5px] leading-relaxed text-[var(--ink3)]">
            <Lock size={15} className="mt-0.5 shrink-0 text-[var(--g600)]" />
            Your password is stored encrypted. Never share it with anyone.
          </p>
        </div>
      )}

      {/* ---------- Step 4: photos ---------- */}
      {step === 3 && (
        <div className="wizard-step" key="s3">
          <p className="text-[14px] leading-relaxed text-[var(--ink2)]">Add a profile photo and a cover photo so friends can recognise you easily. You can skip this and add them later from Settings.</p>

          <div className="photo-zone mt-4">
            <Avatar name={name || 'You'} src={avatar} size={72} />
            <div>
              <label className="upload-label">
                {uploading === 'avatar' ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} Add profile photo
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0], 'avatar')} aria-label="Choose a profile photo" />
              </label>
              {avatar && <button type="button" className="photo-remove" onClick={() => setAvatar('')}><X size={14} /> Remove</button>}
              <p className="mt-1.5 text-[12px] text-[var(--ink3)]">A square photo looks best</p>
            </div>
          </div>

          <div className="photo-zone mt-3">
            <div className="cover-thumb" style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
              {!cover && <ImageIcon size={22} className="text-white/85" />}
            </div>
            <div>
              <label className="upload-label">
                {uploading === 'cover' ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />} Add cover photo
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0], 'cover')} aria-label="Choose a cover photo" />
              </label>
              {cover && <button type="button" className="photo-remove" onClick={() => setCover('')}><X size={14} /> Remove</button>}
              <p className="mt-1.5 text-[12px] text-[var(--ink3)]">A wide photo (16:9) looks best</p>
            </div>
          </div>

          <button type="button" className="skip-link mt-4" onClick={finish} disabled={busy || !!uploading}>
            Skip without photos <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* ---------- Step 5: existing account(s) on this email/phone ---------- */}
      {step === 4 && (
        <div className="wizard-step" key="s-choice">
          <div className="text-center">
            <div className="perm-icon perm-icon-mail mx-auto"><MailCheck size={30} /></div>
            <h2 className="mt-3 text-[19px] font-extrabold text-[var(--g900)]">An account already exists for this address</h2>
            <p className="mx-auto mt-2 max-w-[380px] text-[14px] leading-relaxed text-[var(--ink3)]">
              <b className="text-[var(--ink2)]">{choiceContext?.extra?.email || choiceContext?.extra?.phone}</b> has the following account(s) on this website. Choose one to sign in, or create a new account with the same address. Like Facebook, one Gmail/number can have multiple accounts.
            </p>
          </div>
          <div className="mt-4 grid gap-2">
            {choiceAccounts.map((acc) => (
              <div key={acc.id || acc.username} className="choice-account-row">
                <Avatar name={acc.name} src={acc.avatar} size={46} />
                <span className="min-w-0 flex-1 text-left">
                  <b className="block truncate text-[15px] text-[var(--ink)]">{acc.name}</b>
                  <small className="block truncate text-[12.5px] text-[var(--ink3)]">@{acc.username} · · created with this {choiceContext?.extra?.email ? 'Gmail' : 'number'}</small>
                </span>
                <button type="button" className="primary-btn !px-4 !py-2 text-[13px]" onClick={() => pickExistingAccount(acc)}>
                  Continue with this account
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="primary-btn w-full mt-4 !py-3" onClick={createNewAccountFromChoice} disabled={busy}>
            {busy ? <><Loader2 size={17} className="animate-spin" /> Creating...</> : <>Create a new account (@{username.trim().toLowerCase()})</>}
          </button>
          <p className="mt-2 text-center text-[12.5px] text-[var(--ink3)]">The new account will use the name, date of birth and username above, and will share the same Gmail/number.</p>
          <button type="button" className="skip-link mt-3 mx-auto flex" onClick={useDifferentContact}>Use a different Gmail/number <ArrowRight size={15} /></button>
        </div>
      )}

      {/* ---------- Step 6 (app only): permission ---------- */}
      {step === 5 && (
        <div className="wizard-step text-center" key="s4">
          <div className="perm-icon mx-auto"><BellRing size={30} /></div>
          <h2 className="mt-3 text-[19px] font-extrabold text-[var(--g900)]">Welcome to the app, {name.trim().split(' ')[0]}!</h2>
          <p className="mx-auto mt-2 max-w-[380px] text-[14px] leading-relaxed text-[var(--ink3)]">
            You are in app mode. Allow notifications to get messages and notifications first. You can also skip this, go straight to your dashboard, and turn them on later in Settings.
          </p>
          <button type="button" className="primary-btn mt-5 w-full !py-3" onClick={grantPermission}>
            <BellRing size={17} /> Turn on notifications
          </button>
          <button type="button" className="skip-link mt-3" onClick={() => { router.replace(destination()); router.refresh(); }}>
            Not now. Go to dashboard <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* ---------- Footer buttons ---------- */}
      {step < 4 && (
        <div className="wizard-footer">
          {step > 0 ? (
            <button type="button" className="chip-btn" onClick={goBack}><ArrowLeft size={16} /> Back</button>
          ) : <span />}
          {step < 3 ? (
            <button type="button" className="primary-btn" onClick={goNext}>Next step <ArrowRight size={16} /></button>
          ) : (
            <button type="button" className="primary-btn" onClick={finish} disabled={busy || !!uploading}>
              {busy ? <><Loader2 size={16} className="animate-spin" /> Creating your account...</> : contactType === 'email' ? <><MailCheck size={17} /> Verify with Google</> : <><Check size={17} strokeWidth={2.6} /> Finish</>}
            </button>
          )}
        </div>
      )}

      <p className="mt-4 text-center text-[13px] text-[var(--ink3)]">
        Already have an account?{' '}
        <Link href={next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="font-bold text-[var(--g700)] hover:text-[var(--cmyk-m)]">Log in</Link>
      </p>
      <p className="mt-2 flex items-center justify-center gap-1.5 text-[11.5px] text-[var(--ink3)]">
        <Smartphone size={13} /> {typeof window !== 'undefined' && isStandaloneApp() ? 'Signing up in the app' : 'Signing up on the website'}
      </p>
    </section>
  );
}
