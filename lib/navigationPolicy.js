// Centralized Left Rail (primary navigation) visibility policy.
//
// The rail is shown on primary browsing pages and hidden on focused or
// immersive workflows. Route patterns are classified here — never by
// scattering pathname checks across components. Unknown routes default to
// SHOW so primary navigation is never hidden by accident.

const HIDDEN_EXACT = new Set([
  '/login',
  '/register',
  '/post/create',
  '/reels/create',
  '/marketplace/new',
  '/_not-found',
]);

const HIDDEN_PREFIXES = [
  '/legal/', // standalone legal documents
];

const HIDDEN_PATTERNS = [
  /^\/messages\/[^/]+$/, // mobile full-screen conversation (desktop uses /messages)
  /\/edit$/, // focused editing workflows
];

export function isLeftRailVisible(pathname) {
  if (!pathname || typeof pathname !== 'string') return true;
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  if (HIDDEN_EXACT.has(path)) return false;
  if (HIDDEN_PREFIXES.some((prefix) => path.startsWith(prefix))) return false;
  if (HIDDEN_PATTERNS.some((pattern) => pattern.test(path))) return false;
  return true;
}
