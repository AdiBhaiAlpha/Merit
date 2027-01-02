// Centralized page-layout (rail visibility) policy for the Merit app shell.
//
// Every routed page is classified exactly once, here. The Left Rail
// (primary navigation) and Right Rail (contextual suggestions/activity) are
// controlled independently:
//
//   showLeftRail  — primary navigation rail
//   showRightRail — contextual right rail
//
// Rules:
//   SHOW BOTH   — general browsing pages (feed, friends, marketplace,
//                 notifications, profile, post details, explore/search…)
//   LEFT ONLY   — reels player, settings, account center, desktop messages,
//                 and the dedicated dashboard workspace (it has its own
//                 contextual panels, not the generic right rail)
//   HIDE BOTH   — auth, legal, focused creation/editing workflows, and
//                 immersive/full-screen media or conversation screens
//
// Unknown routes default to SHOW BOTH so primary navigation is never hidden
// by accident. Route patterns are matched on the normalized pathname only.

const BOTH_EXACT = new Set([
  '/',
  '/friends',
  '/explore',
  '/search',
  '/notifications',
  '/get-app',
  '/logs',
  '/marketplace',
]);

const LEFT_ONLY_EXACT = new Set([
  '/reels', // immersive player needs the horizontal space
  '/dashboard', // dedicated workspace layout with its own panels
  '/messages', // desktop two-panel inbox: left rail + list + chat, no right rail
  '/account', // account center uses a dedicated layout
]);

const LEFT_ONLY_PREFIXES = [
  '/settings', // dedicated settings layout, no generic right rail
];

const HIDDEN_BOTH_EXACT = new Set([
  '/login',
  '/register',
  '/bugbee', // AI tester auto-sign-in redirect, no chrome
  '/post/create',
  '/reels/create',
  '/marketplace/new',
  '/_not-found',
]);

const HIDDEN_BOTH_PREFIXES = [
  '/legal/', // standalone legal documents
];

const HIDDEN_BOTH_PATTERNS = [
  /^\/messages\/[^/]+$/, // mobile full-screen active conversation
  /\/edit$/, // focused editing workflows (e.g. /marketplace/:id/edit)
];

function normalize(pathname) {
  if (!pathname || typeof pathname !== 'string') return '/';
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function getRailVisibility(pathname) {
  const path = normalize(pathname);

  // Focused / immersive / auth / legal: hide both rails.
  if (
    HIDDEN_BOTH_EXACT.has(path)
    || HIDDEN_BOTH_PREFIXES.some((prefix) => path.startsWith(prefix))
    || HIDDEN_BOTH_PATTERNS.some((pattern) => pattern.test(path))
  ) {
    return { showLeftRail: false, showRightRail: false };
  }

  // Primary navigation only.
  if (
    LEFT_ONLY_EXACT.has(path)
    || LEFT_ONLY_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
  ) {
    return { showLeftRail: true, showRightRail: false };
  }

  // Marketplace product details and post details keep both rails.
  if (/^\/marketplace\/[^/]+$/.test(path) || /^\/post\/[^/]+$/.test(path)) {
    return { showLeftRail: true, showRightRail: true };
  }

  // Everything else is a general browsing page.
  return { showLeftRail: true, showRightRail: true };
}

export function isLeftRailVisible(pathname) {
  return getRailVisibility(pathname).showLeftRail;
}

export function isRightRailVisible(pathname) {
  return getRailVisibility(pathname).showRightRail;
}
