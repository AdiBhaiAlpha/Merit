'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Bell, Eye, EyeOff, Globe, Loader2, Lock, Monitor, Moon, Palette,
  RotateCcw, Shield, SlidersHorizontal, Smartphone, Sun, Trash2, Volume2, X,
} from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import StorageCard from '@/components/StorageCard';
import { deletePost, deleteUser, getPosts, getUsers, patchUser } from '@/lib/db';
import { hashPassword, isAnonymousSession, setAnonymousMode, setSession, useSession } from '@/lib/client';
import { auth, updatePassword } from '@/lib/auth';
import { formatCount, savePrefs, toggleMuteAuthor, usePrefs } from '@/lib/preferences';
import { isNativeApp } from '@/lib/platform/bridge';
import { clearSeenHistory, getSeenCount, getTopTopics, removeLearnedTopic, resetInterestProfile } from '@/lib/signals';

const SECTIONS = [
  { id: 'feed', label: 'Feed & algorithm', icon: SlidersHorizontal },
  { id: 'privacy', label: 'Privacy & anonymous', icon: Shield },
  { id: 'security', label: 'Security & login', icon: Lock },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette },
];

function SwitchRow({ title, desc, checked, onToggle }) {
  return (
    <div className="setting-row">
      <div className="min-w-0 flex-1">
        <b className="block text-[14.5px] text-[var(--ink)]">{title}</b>
        {desc && <small className="block text-[12.5px] leading-relaxed text-[var(--ink3)]">{desc}</small>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`switch-track ${checked ? 'is-on' : ''}`}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}

function SettingsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const prefs = usePrefs();
  const fmt = (n) => formatCount(n, prefs.numberFormat);

  const initialSec = SECTIONS.some((s) => s.id === params.get('tab')) ? params.get('tab') : 'feed';
  const [section, setSection] = useState(initialSec);
  const [record, setRecord] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [anonHours, setAnonHours] = useState(24);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [topics, setTopics] = useState([]);
  const [seenCount, setSeenCount] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  const [nativeApp, setNativeApp] = useState(false);

  useEffect(() => {
    setNativeApp(isNativeApp());
  }, []);

  useEffect(() => {
    const t = params.get('tab');
    if (t && SECTIONS.some((s) => s.id === t)) setSection(t);
  }, [params]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#anonymous') setSection('privacy');
    const iv = setInterval(() => setNowTick(Date.now()), 60000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!session) return;
    setTopics(getTopTopics(12));
    setSeenCount(getSeenCount());
    getUsers().then((us) => {
      const found = (us || []).find((u) => u.id === session.id || u.username === session.username);
      setRecord(found || null);
    }).catch(() => {});
  }, [session]);

  const anonActive = isAnonymousSession(session) && session.anonymousUntil > nowTick;
  const anonLeftHrs = anonActive ? Math.max(1, Math.ceil((session.anonymousUntil - nowTick) / 3600000)) : 0;

  if (!session) {
    return (
      <main className="single-col">
        <section className="glass-card text-center">
          <p className="font-bold text-[var(--g900)]">Log in to view settings</p>
          <Link href="/login?next=/settings" className="primary-btn mt-4">Log in</Link>
        </section>
      </main>
    );
  }

  const updatePref = (patch, note = '') => {
    savePrefs(patch, session?.id);
    if (note) { setMsg(note); setError(''); setTimeout(() => setMsg(''), 2500); }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPw) { setError('The two passwords do not match.'); return; }
    setBusy('pw'); setError(''); setMsg('');
    try {
      const passwordHash = await hashPassword(newPassword);
      if (record && !String(record.id).startsWith('seed-')) await patchUser(record.id, { passwordHash });
      if (auth.currentUser) { try { await updatePassword(auth.currentUser, newPassword); } catch {} }
      setNewPassword(''); setConfirmPw('');
      setMsg('Password updated successfully.');
    } catch { setError('Could not update your password.'); }
    finally { setBusy(''); }
  };

  const toggleAnonymous = async () => {
    setBusy('anon'); setError(''); setMsg('');
    try {
      if (anonActive) {
        await setAnonymousMode(false);
        setMsg('Anonymous mode is off. Activity will now appear under your real name.');
      } else {
        await setAnonymousMode(true, anonHours);
        setMsg(`Anonymous mode is on (${fmt(anonHours)} hours).`);
      }
    } catch { setError('Could not change anonymous mode.'); }
    finally { setBusy(''); }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Are you sure? Your account will be permanently deleted. This cannot be undone.')) return;
    setBusy('delete');
    try {
      const all = await getPosts().catch(() => null);
      const uid = record?.id || session?.id;
      for (const post of all || []) {
        if (post.ownerId === uid || post.authorId === uid) await deletePost(post.id);
      }
    } catch {}
    if (record) await deleteUser(record.id);
    try {
      localStorage.removeItem('deshbook-my-reactions');
      localStorage.removeItem('deshbook-following');
      localStorage.removeItem('deshbook-read-notifs');
    } catch {}
    setSession(null);
    router.push('/register');
    router.refresh();
  };

  const pwStrength = Math.min(4, (newPassword.length >= 6 ? 1 : 0) + (newPassword.length >= 10 ? 1 : 0) + (/[A-Z0-9]/.test(newPassword) ? 1 : 0) + (/[^a-zA-Z0-9]/.test(newPassword) ? 1 : 0));

  return (
    <div className="settings-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="page-title">Settings & privacy</h1>
            <p className="page-sub">Control your feed algorithm, privacy, security, notifications and theme.</p>
          </div>
          <div className="flex gap-2">
            <Link href={`/profile/${session.username}`} className="chip-btn !py-1.5 !text-[13px]">Edit profile</Link>
            <Link href="/account" className="chip-btn !py-1.5 !text-[13px]">Account Center</Link>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3" role="tablist" aria-label="Settings sections">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={section === id}
              className={`settings-cat-pill ${section === id ? 'is-active' : ''}`}
              onClick={() => { setSection(id); setMsg(''); setError(''); }}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {msg && <p className="form-ok mb-3" role="status">{msg}</p>}
        {error && <p className="form-error mb-3" role="alert">{error}</p>}

        {/* 1. Feed & Algorithm */}
        {section === 'feed' && (
          <section className="glass-card grid gap-5">
            <div>
              <h2 className="text-[18px] font-extrabold text-[var(--g900)]">Newsfeed algorithm</h2>
              <p className="text-[13px] text-[var(--ink3)]">You decide how the feed is arranged on each refresh.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Feed mode">
                {[
                  { id: 'balanced', title: 'Balanced (Facebook style)', desc: 'A mix of new, viral and your favorites on every refresh.' },
                  { id: 'fresh', title: 'Newest posts first', desc: 'Top priority for freshly published and unseen posts.' },
                  { id: 'viral', title: 'Viral & trending first', desc: 'Posts getting the most reactions, comments and shares.' },
                  { id: 'friends', title: 'Friends first', desc: 'Posts from people you follow always come first.' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={prefs.feedMode === m.id}
                    onClick={() => updatePref({ feedMode: m.id }, `Feed mode "${m.title}" set.`)}
                    className={`mode-card ${prefs.feedMode === m.id ? 'is-active' : ''}`}
                  >
                    <b className="block text-[14px]">{m.title}</b>
                    <small className="block text-[12px] text-[var(--ink3)]">{m.desc}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-4">
              <div className="flex items-center justify-between">
                <b className="text-[14.5px] text-[var(--ink)]">New-post discovery level</b>
                <span className="font-extrabold text-[var(--g700)]">{fmt(prefs.exploreRatio)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={prefs.exploreRatio}
                onChange={(e) => updatePref({ exploreRatio: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--g600)]"
              />
              <p className="text-[12px] text-[var(--ink3)]">Higher means more unseen posts and posts from new people on each refresh.</p>
            </div>

            <div className="border-t border-[var(--line)] pt-2">
              <SwitchRow
                title="Show why this post is shown"
                desc="Show a small ‘Suggested · Viral / New for you’ badge above posts."
                checked={prefs.showReasons}
                onToggle={() => updatePref({ showReasons: !prefs.showReasons })}
              />
            </div>

            <div className="border-t border-[var(--line)] pt-4 grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <b className="text-[14.5px] text-[var(--ink)]">Seen-post history ({fmt(seenCount)})</b>
                  <small className="block text-[12.5px] text-[var(--ink3)]">Resetting re-ranks all posts from scratch.</small>
                </div>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() => { clearSeenHistory(); setSeenCount(0); setMsg('Seen history reset!'); }}
                >
                  <RotateCcw size={14} /> Reset seen history
                </button>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <b className="text-[14px] text-[var(--ink)]">Learned interest topics</b>
                  {topics.length > 0 && (
                    <button
                      type="button"
                      className="text-[12.5px] font-bold text-[var(--cmyk-m)] hover:underline"
                      onClick={() => { resetInterestProfile(); setTopics([]); setSeenCount(0); setMsg('Algorithm interests fully reset.'); }}
                    >
                      Reset all
                    </button>
                  )}
                </div>
                {topics.length === 0 ? (
                  <p className="text-[13px] text-[var(--ink3)]">No topics learned yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {topics.map(([t]) => (
                      <span key={t} className="inline-flex items-center gap-1 rounded-full bg-[var(--g100)] px-3 py-1 text-[12.5px] font-bold text-[var(--g800)]">
                        {t}
                        <button type="button" onClick={() => { removeLearnedTopic(t); setTopics(getTopTopics(12)); }} aria-label={`${t} Remove`}>
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 2. Privacy & Anonymous */}
        {section === 'privacy' && (
          <section className="glass-card grid gap-4">
            <h2 className="text-[18px] font-extrabold text-[var(--g900)]">Privacy & anonymous mode</h2>

            <div>
              <b className="block text-[14.5px] text-[var(--ink)]">Default post audience</b>
              <p className="mb-2 text-[12.5px] text-[var(--ink3)]">Who can see new posts or shares by default.</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'public', label: 'Public', icon: Globe },
                  { id: 'friends', label: 'Friends', icon: Shield },
                  { id: 'only_me', label: 'Only me', icon: Lock },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`settings-cat-pill ${prefs.defaultAudience === id ? 'is-active' : ''}`}
                    onClick={() => updatePref({ defaultAudience: id }, `Default audience "${label}" saved.`)}
                  >
                    <Icon size={15} /> {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-2">
              <SwitchRow
                title="Show online status"
                desc="When off, others cannot see when you are active."
                checked={prefs.showOnlineStatus}
                onToggle={() => updatePref({ showOnlineStatus: !prefs.showOnlineStatus }, 'Online status updated.')}
              />
            </div>

            <div id="anonymous" className="border-t border-[var(--line)] pt-4 grid gap-3">
              <h3 className="flex items-center gap-2 text-[15.5px] font-bold text-[var(--g900)]">
                <EyeOff size={17} className="text-[var(--cmyk-m)]" /> Anonymous Mode
              </h3>
              <p className="text-[13px] leading-relaxed text-[var(--ink3)]">
                When on, all your posts, comments, reactions and shares will appear as <b>"Anonymous user"</b>. Activities from that period stay private even after you turn the mode off.
              </p>
              {anonActive ? (
                <>
                  <p className="form-ok">Anonymous mode is active. About {fmt(anonLeftHrs)} hours left.</p>
                  <button type="button" className="primary-btn justify-self-start" onClick={toggleAnonymous} disabled={busy === 'anon'}>
                    {busy === 'anon' ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />} Turn off anonymous mode
                  </button>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {[6, 12, 24].map((h) => (
                      <button key={h} type="button" className={`tag-chip ${anonHours === h ? '!bg-[var(--g700)] !text-white' : ''}`} onClick={() => setAnonHours(h)}>
                        {fmt(h)} hours
                      </button>
                    ))}
                  </div>
                  <button type="button" className="primary-btn justify-self-start" onClick={toggleAnonymous} disabled={busy === 'anon'}>
                    {busy === 'anon' ? <Loader2 size={16} className="animate-spin" /> : <EyeOff size={16} />} Turn on anonymous mode
                  </button>
                </>
              )}
            </div>

            <div className="border-t border-[var(--line)] pt-4">
              <h3 className="mb-2 flex items-center gap-2 text-[15px] font-bold text-[var(--ink)]">
                <Volume2 size={16} /> Muted accounts ({fmt(prefs.mutedAuthors.length)})
              </h3>
              {prefs.mutedAuthors.length === 0 ? (
                <p className="text-[13px] text-[var(--ink3)]">No accounts are muted.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {prefs.mutedAuthors.map((u) => (
                    <span key={u} className="inline-flex items-center gap-2 rounded-full bg-[#fdeef6] px-3 py-1.5 text-[13px] font-bold text-[#b0005e]">
                      @{u}
                      <button type="button" onClick={() => { toggleMuteAuthor(u, session.id); setMsg(`@${u} unmuted.`); }}>
                        Unmute
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* 3. Security & Login */}
        {section === 'security' && (
          <section className="glass-card grid gap-5">
            <h2 className="text-[18px] font-extrabold text-[var(--g900)]">Security & login</h2>

            <form onSubmit={changePassword} className="grid max-w-[460px] gap-3">
              <h3 className="text-[15px] font-bold text-[var(--g800)]">Change password</h3>
              <label className="field-label">New password
                <span className="relative block">
                  <input className="field-input pr-12!" type={showPw ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={4} />
                  <button type="button" className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center text-[var(--color-gray)]" onClick={() => setShowPw((v) => !v)}>
                    {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              {newPassword && (
                <div className="pw-strength" aria-label="Password strength">
                  {[0, 1, 2, 3].map((i) => <span key={i} className={i < pwStrength ? `on s${Math.max(0, pwStrength - 1)}` : ''} />)}
                </div>
              )}
              <label className="field-label">Confirm new password
                <input className="field-input" type={showPw ? 'text' : 'password'} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} required minLength={4} />
              </label>
              <button type="submit" className="primary-btn justify-self-start" disabled={busy === 'pw'}>
                {busy === 'pw' ? <Loader2 size={16} className="animate-spin" /> : 'Update password'}
              </button>
            </form>

            <div className="border-t border-[var(--line)] pt-4">
              <h3 className="text-[15px] font-bold text-[var(--ink)]">Active session</h3>
              <p className="mt-1 text-[13px] text-[var(--ink3)]">Username: <b>@{session.username}</b> · Your current browser session is active.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link href="/account?tab=accounts" className="chip-btn">Account switcher & data export</Link>
              </div>
            </div>

            <StorageCard />

            <div className="border-t border-[var(--line)] pt-4">
              <h3 className="text-[15px] font-bold text-[#b0005e]">Danger zone · Delete account</h3>
              <p className="mt-1 text-[13px] text-[var(--ink3)]">Your account, posts, comments and photos will be permanently deleted. This cannot be undone.</p>
              <button type="button" className="danger-btn mt-3" onClick={deleteAccount} disabled={busy === 'delete'}>
                <Trash2 size={16} /> {busy === 'delete' ? 'Deleting...' : 'Delete account permanently'}
              </button>
            </div>
          </section>
        )}

        {/* 4. Notifications */}
        {section === 'notifications' && (
          <section className="glass-card grid gap-1">
            <h2 className="mb-2 text-[18px] font-extrabold text-[var(--g900)]">Notification preferences</h2>
            {[
              { k: 'reactions', title: 'Reaction notifications', desc: 'Notify me when someone reacts to my post.' },
              { k: 'comments', title: 'Comments & replies', desc: 'Notify me when my post gets a comment or reply.' },
              { k: 'shares', title: 'Share notifications', desc: 'Notify me when someone shares my post.' },
              { k: 'posts', title: 'New posts from people I follow', desc: 'When people you follow publish a new post.' },
              { k: 'messages', title: 'Message alerts', desc: 'Show a badge and dot for new inbox messages.' },
            ].map((item) => (
              <SwitchRow
                key={item.k}
                title={item.title}
                desc={item.desc}
                checked={prefs.notifPrefs?.[item.k] !== false}
                onToggle={() => updatePref({ notifPrefs: { [item.k]: !(prefs.notifPrefs?.[item.k] !== false) } })}
              />
            ))}
          </section>
        )}

        {/* 5. Appearance & Display */}
        {section === 'appearance' && (
          <section className="glass-card grid gap-5">
            <h2 className="text-[18px] font-extrabold text-[var(--g900)]">Appearance & display</h2>

            <div>
              <b className="mb-2 block text-[14.5px] text-[var(--ink)]">Theme</b>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`mode-card flex flex-col items-center gap-1.5 ${prefs.theme === id ? 'is-active' : ''}`}
                    onClick={() => updatePref({ theme: id }, `Theme "${label}" on.`)}
                  >
                    <Icon size={20} />
                    <b className="text-[13.5px]">{label}</b>
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-4">
              <b className="mb-2 block text-[14.5px] text-[var(--ink)]">Font size</b>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'compact', label: 'Small' },
                  { id: 'normal', label: 'Normal' },
                  { id: 'large', label: 'Large' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`settings-cat-pill ${prefs.fontSize === f.id ? 'is-active' : ''}`}
                    onClick={() => updatePref({ fontSize: f.id })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-4">
              <b className="mb-2 block text-[14.5px] text-[var(--ink)]">Number format (reactions / comments / shares)</b>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`settings-cat-pill ${prefs.numberFormat === 'en' ? 'is-active' : ''}`} onClick={() => updatePref({ numberFormat: 'en' })}>
                  English (1, 2, 3)
                </button>
                <button type="button" className={`settings-cat-pill ${prefs.numberFormat === 'bn' ? 'is-active' : ''}`} onClick={() => updatePref({ numberFormat: 'bn' })}>
                  Bengali (1, 2, 3)
                </button>
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-2">
              <SwitchRow
                title="Reduce motion"
                desc="Minimizes motion effects for faster, steadier scrolling."
                checked={!!prefs.reducedMotion}
                onToggle={() => updatePref({ reducedMotion: !prefs.reducedMotion })}
              />
            </div>

            {!nativeApp && (
              <div className="border-t border-[var(--line)] pt-4">
                <h3 className="flex items-center gap-2 text-[15px] font-bold text-[var(--ink)]"><Smartphone size={17} className="text-[var(--g700)]" /> Merit. app</h3>
                <p className="mt-1 text-[13px] text-[var(--ink3)]">You will get the right package for your device (Android phone/tablet, iPhone/iPad, Windows, Linux, Mac).</p>
                <Link href="/get-app" className="primary-btn mt-3">
                  <Smartphone size={16} /> Download the app
                </Link>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<main className="single-col"><div className="skeleton" style={{ minHeight: 300 }} /></main>}>
      <SettingsContent />
    </Suspense>
  );
}
