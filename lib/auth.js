'use client';

// Firebase Auth (identity + verification). App profiles/session still live in
// RTDB/D1 + the session cookie (see lib/db.js / lib/client.js) for now.
//
// LAZY LOADING: the Firebase SDK (~130 KB) is loaded on demand via dynamic
// import, NOT at module import time. This module is imported (transitively)
// by the Header on every page, so an eager `getAuth()` here used to pull the
// whole SDK — plus Firebase's auth iframe from *.firebaseapp.com — into the
// critical path of the homepage. Now `lib/auth.js` itself is a tiny shim and
// the real SDK chunk is fetched only when an auth action actually happens
// (login/signup submit, password change, media upload token, logout click).

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBIuJFn74hJK1LT_Shcl-Y5DMgiOArB8Ps',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'shipu-ai.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'shipu-ai',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:953122849300:web:f821f1a161ce7879001d01',
};

let fbPromise = null;
let realAuth = null;
let currentUser = null;
let authStateReady = false;
const authListeners = new Set();

// Kept for backwards compatibility (no current external importers); null
// until the SDK has been lazily loaded.
export let firebaseApp = null;

function loadFirebase() {
  if (!fbPromise) {
    fbPromise = (async () => {
      const [{ initializeApp, getApps }, authMod] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
      ]);
      firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      realAuth = authMod.getAuth(firebaseApp);
      try { realAuth.languageCode = 'en'; } catch {}
      // Dev-only: fictional test numbers (Firebase console > Phone numbers for testing).
      if (process.env.NEXT_PUBLIC_FIREBASE_PHONE_TEST_MODE === 'true') {
        try { realAuth.settings.appVerificationDisabledForTesting = true; } catch {}
      }
      // Keep the shim's currentUser/listeners in sync with the real auth state.
      authMod.onAuthStateChanged(realAuth, (user) => {
        currentUser = user;
        authStateReady = true;
        for (const cb of authListeners) { try { cb(user); } catch {} }
      });
      return { authMod, auth: realAuth };
    })();
    // Allow a later retry if the chunk/network failed.
    fbPromise.catch(() => { fbPromise = null; });
  }
  return fbPromise;
}

// Lightweight stand-in for the Firebase Auth instance. `currentUser` is null
// until the SDK loads (call getCurrentFirebaseUser() when you need to await
// the restored session); `onAuthStateChanged` triggers the lazy load and
// forwards real auth-state events, mirroring the Firebase API.
export const auth = {
  get currentUser() { return currentUser; },
  onAuthStateChanged(cb) {
    authListeners.add(cb);
    if (authStateReady && realAuth) {
      queueMicrotask(() => { if (authListeners.has(cb)) { try { cb(currentUser); } catch {} } });
    }
    loadFirebase().catch(() => { try { cb(null); } catch {} });
    return () => { authListeners.delete(cb); };
  },
};

// The real signed-in Firebase user, loading the SDK and waiting for session
// restoration (persisted Firebase sessions restore asynchronously, so a
// synchronous `auth.currentUser` right after load can be a false null).
export async function getCurrentFirebaseUser() {
  const { authMod, auth: real } = await loadFirebase();
  if (real.currentUser) return real.currentUser;
  if (authStateReady) return currentUser;
  return new Promise((resolve) => {
    const unsub = authMod.onAuthStateChanged(real, (user) => { unsub(); resolve(user); });
  });
}

export async function getFirebaseIdToken(forceRefresh = false) {
  const user = await getCurrentFirebaseUser().catch(() => null);
  if (!user) return null;
  try { return await user.getIdToken(forceRefresh); } catch { return null; }
}

// Placeholder for firebase/auth's GoogleAuthProvider: captures the custom
// parameters set by callers and is translated to the real provider inside
// signInWithPopup, once the SDK is loaded.
export class GoogleAuthProvider {
  constructor() {
    this._isGoogleAuthProvider = true;
    this._customParameters = null;
    this._scopes = [];
  }
  setCustomParameters(params) { this._customParameters = params; return this; }
  addScope(scope) { this._scopes.push(scope); return this; }
}

function toRealProvider(authMod, provider) {
  if (provider?._isGoogleAuthProvider) {
    const real = new authMod.GoogleAuthProvider();
    if (provider._customParameters) real.setCustomParameters(provider._customParameters);
    for (const scope of provider._scopes) real.addScope(scope);
    return real;
  }
  return provider;
}

// The wrappers below keep the same call shapes as firebase/auth
// (`signInWithPopup(auth, provider)`, …) so existing call sites barely
// change; the first argument is accepted for compatibility and ignored —
// the real Auth instance is resolved internally after the lazy load.

export async function signInWithPopup(_authArg, provider) {
  const { authMod, auth: real } = await loadFirebase();
  return authMod.signInWithPopup(real, toRealProvider(authMod, provider));
}

export async function signInWithEmailAndPassword(_authArg, email, password) {
  const { authMod, auth: real } = await loadFirebase();
  return authMod.signInWithEmailAndPassword(real, email, password);
}

export async function createUserWithEmailAndPassword(_authArg, email, password) {
  const { authMod, auth: real } = await loadFirebase();
  return authMod.createUserWithEmailAndPassword(real, email, password);
}

export async function sendEmailVerification(user) {
  const { authMod } = await loadFirebase();
  const target = (user && typeof user === 'object' && 'uid' in user) ? user : await getCurrentFirebaseUser();
  return authMod.sendEmailVerification(target);
}

// `user` may be a real Firebase user (e.g. cred.user) or null/anything else,
// in which case the currently signed-in user is resolved (awaiting session
// restoration) — this is what Settings/Signup need.
export async function updatePassword(user, newPassword) {
  const { authMod } = await loadFirebase();
  const target = (user && typeof user === 'object' && 'uid' in user) ? user : await getCurrentFirebaseUser();
  if (!target) {
    throw Object.assign(new Error('No Firebase user is signed in.'), { code: 'auth/no-current-user' });
  }
  return authMod.updatePassword(target, newPassword);
}

export async function signOutFirebase() {
  try {
    const { authMod, auth: real } = await loadFirebase();
    await authMod.signOut(real);
  } catch {}
}

// ---------- Phone OTP (SMS) with invisible reCAPTCHA, per Firebase docs ----------
let verifier = null;

export async function getPhoneVerifier(containerId = 'recaptcha-container') {
  const { authMod, auth: real } = await loadFirebase();
  if (verifier) { try { verifier.clear(); } catch {} verifier = null; }
  verifier = new authMod.RecaptchaVerifier(real, containerId, {
    size: 'invisible',
    callback: () => {},
    'expired-callback': () => { resetPhoneVerifier(); },
  });
  return verifier;
}

export function resetPhoneVerifier() {
  try { verifier?.clear(); } catch {}
  verifier = null;
}

export async function sendPhoneOtp(e164Phone, containerId = 'recaptcha-container') {
  const { authMod, auth: real } = await loadFirebase();
  const appVerifier = await getPhoneVerifier(containerId);
  return authMod.signInWithPhoneNumber(real, e164Phone, appVerifier);
}

// ---------- English error messages for Firebase Auth codes ----------
export function fbErrorMessage(err) {
  const code = err?.code || '';
  const map = {
    'auth/operation-not-allowed': 'This sign-in method is not enabled yet in Firebase. Enable the Email/Phone provider in the console.',
    'auth/email-already-in-use': 'An account already exists with this email. Please log in.',
    'auth/invalid-email': 'The email address is not valid.',
    'auth/weak-password': 'The password is too weak. Please use at least 6 characters.',
    'auth/user-not-found': 'This account could not be found.',
    'auth/wrong-password': 'The password is incorrect. Please try again.',
    'auth/invalid-credential': 'The email or password is incorrect. Please try again.',
    'auth/invalid-verification-code': 'The code is incorrect. Please re-enter the 6-digit code sent by SMS.',
    'auth/code-expired': 'The code has expired. Please request a new code.',
    'auth/session-expired': 'The session has expired. Please request a new code.',
    'auth/too-many-requests': 'Too many attempts. Please try again after a short while.',
    'auth/quota-exceeded': "Today's SMS quota is exhausted. Please try again later.",
    'auth/missing-phone-number': 'Please enter a mobile number.',
    'auth/invalid-phone-number': 'The mobile number is not in the correct format.',
    'auth/captcha-check-failed': 'reCAPTCHA verification failed. Please reload the page and try again.',
    'auth/invalid-app-credential': 'This domain is not authorized in Firebase. Add merit.asf.run / deshbook.vercel.app.',
    'auth/app-not-authorized': 'This domain is not authorized in Firebase. Add merit.asf.run.',
    'auth/network-request-failed': 'Network problem. Please fix the connection and try again.',
    'auth/popup-closed-by-user': 'The Google sign-in window was closed. Please try again.',
    'auth/cancelled-popup-request': 'Google sign-in was already in progress. Please wait a moment and try again.',
    'auth/popup-blocked': 'The browser blocked the pop-up. Please allow pop-ups and try again.',
    'auth/account-exists-with-different-credential': 'This email is registered with a different method. Please log in with that method.',
    'auth/requires-recent-login': 'For security, please log in again and try again.',
    'auth/no-current-user': 'Your session has expired. Please log in again and try again.',
  };
  return map[code] || err?.message || 'Something went wrong. Please try again.';
}
