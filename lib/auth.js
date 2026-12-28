'use client';
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  RecaptchaVerifier,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updatePassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';

// Firebase Auth (identity + verification). App profiles/session still live in
// RTDB + the session cookie (see lib/db.js / lib/client.js) for now.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBIuJFn74hJK1LT_Shcl-Y5DMgiOArB8Ps',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'shipu-ai.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'shipu-ai',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:953122849300:web:f821f1a161ce7879001d01',
};

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
try { auth.languageCode = 'en'; } catch {}

// Dev-only: fictional test numbers (Firebase console > Phone numbers for testing).
if (process.env.NEXT_PUBLIC_FIREBASE_PHONE_TEST_MODE === 'true') {
  try { auth.settings.appVerificationDisabledForTesting = true; } catch {}
}

export {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  updatePassword,
  GoogleAuthProvider,
  signInWithPopup,
};

export async function signOutFirebase() {
  try { await fbSignOut(auth); } catch {}
}

// ---------- Phone OTP (SMS) with invisible reCAPTCHA, per Firebase docs ----------
let verifier = null;

export function getPhoneVerifier(containerId = 'recaptcha-container') {
  if (verifier) { try { verifier.clear(); } catch {} verifier = null; }
  verifier = new RecaptchaVerifier(auth, containerId, {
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
  const appVerifier = getPhoneVerifier(containerId);
  return signInWithPhoneNumber(auth, e164Phone, appVerifier);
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
  };
  return map[code] || err?.message || 'Something went wrong. Please try again.';
}
