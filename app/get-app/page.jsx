'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Apple, AppWindow, Download, MonitorSmartphone, Share, Smartphone } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { isNativeApp as detectNativeApp } from '@/lib/platform/bridge';

const APK_URL = 'https://github.com/AdiBhaiAlpha/Merit/releases/download/v1.1.7/Merit-Android.apk';
const APK_FILENAME = 'Merit-Android.apk';
const APK_VERSION = '1.1.7';
const APK_SIZE = '13.7 MiB';
const APK_MIN_ANDROID = 'Android 5.0+ (API 21)';

// Device-aware app download hub (website only).
// Inside the installed Android app, zero download/install UI is rendered.
function detectPlatform(ua = '', navPlatform = '') {
  const u = ua.toLowerCase();
  const isIPad = /ipad/.test(u) || (navPlatform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (/iphone|ipod/.test(u)) return 'ios';
  if (isIPad) return 'ipad';
  if (/android/.test(u)) return /mobile/.test(u) ? 'android' : 'android-tablet';
  if (/win/.test(u)) return 'windows';
  if (/mac/.test(u)) return 'macos';
  if (/linux|x11/.test(u)) return 'linux';
  return 'web';
}

const PLATFORM_INFO = {
  android: { title: 'Merit Android App', file: APK_URL, cta: 'Download for Android', note: `Version ${APK_VERSION} · ${APK_SIZE} · ${APK_MIN_ANDROID}. Live-syncs with Merit via Firebase.` },
  'android-tablet': { title: 'Merit Android App for tablets', file: APK_URL, cta: 'Download for Android', note: `Version ${APK_VERSION} · ${APK_SIZE} · ${APK_MIN_ANDROID}. Live-syncs with Merit via Firebase.` },
  ios: { title: 'For iPhone', file: null, cta: 'Add to Home Screen', note: 'In Safari, tap the Share button and choose "Add to Home Screen". It opens like an app.' },
  ipad: { title: 'For iPad', file: null, cta: 'Add to Home Screen', note: 'In Safari, tap the Share button and choose "Add to Home Screen". It opens like an app.' },
  windows: { title: 'For Windows PC', file: null, cta: 'Install Web App', note: 'Installs from this browser in Chrome/Edge. It opens like an app from the Start menu and desktop.' },
  linux: { title: 'For Linux PC', file: null, cta: 'Install Web App', note: 'Installs as a PWA from Chrome/Chromium.' },
  macos: { title: 'For Mac', file: null, cta: 'Install Web App', note: 'Add it from Safari/Chrome to your Home Screen/Dock for an app-like experience.' },
  web: { title: 'Merit Android App', file: APK_URL, cta: 'Download for Android', note: `Version ${APK_VERSION} · ${APK_SIZE} · ${APK_MIN_ANDROID}. On other devices, install the web app from your browser.` },
};

export default function GetAppPage() {
  const [platform, setPlatform] = useState('web');
  const [pwaReady, setPwaReady] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [checkedEnv, setCheckedEnv] = useState(false);
  const info = PLATFORM_INFO[platform];
  const isAndroid = platform === 'android' || platform === 'android-tablet';

  useEffect(() => {
    setIsNative(detectNativeApp());
    setCheckedEnv(true);
    setPlatform(detectPlatform(navigator.userAgent, navigator.platform));
    const onReady = () => setPwaReady(true);
    window.addEventListener('deshbook:pwa-ready', onReady);
    return () => window.removeEventListener('deshbook:pwa-ready', onReady);
  }, []);

  if (!checkedEnv) {
    return (
      <div className="app-shell">
        <Sidebar />
        <main className="min-w-0">
          <div className="skeleton" style={{ minHeight: 240 }} />
        </main>
      </div>
    );
  }

  if (isNative) {
    return (
      <div className="settings-shell">
        <Sidebar />
        <main className="min-w-0">
          <section className="glass-card p-6 text-center">
            <h1 className="text-[19px] font-extrabold text-[var(--g900)]">You are using the Merit Android App</h1>
            <p className="mt-2 text-[14px] text-[var(--ink2)]">All features are available directly in this app.</p>
            <Link href="/" className="primary-btn mt-4 inline-flex">Back to Feed</Link>
          </section>
        </main>
      </div>
    );
  }

  const primaryAction = () => {
    if (info.file) {
      const a = document.createElement('a');
      a.href = info.file;
      a.download = APK_FILENAME;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    window.dispatchEvent(new Event('deshbook:install'));
  };

  return (
    <div className="settings-shell">
      <Sidebar />
      <main className="min-w-0">
        <div className="mb-3">
          <h1 className="page-title">Download Merit for Android</h1>
          <p className="page-sub">Get the official Merit Android app or install the web app on your device.</p>
        </div>
        <section className="glass-card text-center">
          <span className="app-popup-ico mx-auto"><MonitorSmartphone size={26} /></span>
          <h2 className="mt-3 text-[19px] font-extrabold text-[var(--g900)]">{info.title}</h2>
          <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-[var(--ink3)]">{info.note}</p>

          <button type="button" className="primary-btn mt-5 !px-6 !py-3 text-[15px]" onClick={primaryAction}>
            {info.file ? <Download size={18} /> : isAndroid ? <Smartphone size={18} /> : <AppWindow size={18} />}
            {info.cta}
          </button>

          {info.file && (
            <p className="mt-2.5 text-[12px] font-semibold text-[var(--ink3)]">
              File: {APK_FILENAME} · Version {APK_VERSION} · {APK_SIZE} · {APK_MIN_ANDROID}
            </p>
          )}

          {isAndroid && (
            <p className="mx-auto mt-4 max-w-md rounded-xl bg-[var(--g100)] px-4 py-3 text-left text-[12.5px] leading-relaxed text-[var(--g800)]">
              If your browser warns about installing an app outside Google Play, allow installs from your browser in <b>Settings</b> and try again.
            </p>
          )}
          {(platform === 'ios' || platform === 'ipad') && (
            <p className="mx-auto mt-4 flex max-w-md items-center justify-center gap-2 text-[12.5px] font-bold text-[var(--g700)]">
              <Share size={15} /> Safari → Share → Add to Home Screen
            </p>
          )}
          {!info.file && platform !== 'ios' && platform !== 'ipad' && !pwaReady && (
            <p className="mt-3 text-[12px] text-[var(--ink3)]">If the install button does not appear, use the Install option in your browser address bar or menu.</p>
          )}

          <div className="mt-6 grid gap-2 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--line)] p-3">
              <b className="flex items-center gap-1.5 text-[13px] text-[var(--ink)]"><Smartphone size={15} className="text-[var(--g700)]" /> Android</b>
              <a className="meta-link mt-1 block" href={APK_URL} download={APK_FILENAME}>Download APK ({APK_SIZE} · v{APK_VERSION})</a>
              <small className="block text-[11.5px] text-[var(--ink3)]">{APK_MIN_ANDROID}</small>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-3">
              <b className="flex items-center gap-1.5 text-[13px] text-[var(--ink)]"><Apple size={15} className="text-[var(--g700)]" /> iPhone / iPad</b>
              <span className="meta-link mt-1 block">Safari → Share → Home Screen (PWA)</span>
            </div>
            <div className="rounded-xl border border-[var(--line)] p-3">
              <b className="flex items-center gap-1.5 text-[13px] text-[var(--ink)]"><AppWindow size={15} className="text-[var(--g700)]" /> Windows · Linux · Mac</b>
              <button type="button" className="meta-link mt-1 block" onClick={() => window.dispatchEvent(new Event('deshbook:install'))}>Install Web App</button>
            </div>
          </div>

          <Link href="/" className="meta-link mt-5 inline-block">← Back to newsfeed</Link>
        </section>
      </main>
    </div>
  );
}
