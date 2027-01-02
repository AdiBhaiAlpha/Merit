# Merit — Complete UX/UI + Functional QA Audit

- **Site:** https://merit.asf.run (demo entry: /bugbee, account "Bug Tester")
- **Date:** 2027-01-03 (GMT+6), based on PageSpeed Insights reports captured 2027-01-03 01:30 GMT+6
- **Auditor method:** PageSpeed/Lighthouse automated data (desktop + mobile) cross-checked
  line-by-line against the deployed source code (read-only). A static fetch of /bugbee
  returned the homepage feed shell. No interactive browser session was available in the
  audit environment, so click-through testing, device emulation and screenshots were
  NOT performed. Nothing below is invented: unverified items are labelled as such.
- **Production data / source code:** not modified during the audit itself. Fixes are
  tracked per-item below as they land.

## 1. Automated scores (PageSpeed Insights, Lighthouse 13.9.0)

| Category        | Desktop | Mobile |
|-----------------|--------:|-------:|
| Performance     | 99      | 89     |
| Accessibility   | 97      | 100    |
| Best Practices  | 100     | 100    |
| SEO             | 92      | 92     |

Desktop metrics: FCP 0.3s, LCP 0.5s, TBT 20ms, CLS 0.058, Speed Index 0.8s.
Mobile metrics (Moto G Power, Slow 4G): FCP 1.1s, LCP 2.8s, TBT 40ms, CLS 0.161, Speed Index 3.1s.

Note: the PSI capture predates the latest Vercel promotion by minutes; the flagged
homepage code paths (font, footer, MediaImage, PostCard) are unchanged in that deployment.

## 2. Confirmed bugs (automated evidence + verified in code) — all OPEN at audit time

### C1 [High] Mobile CLS 0.161 — footer shifts 0.153 as post images load
- Evidence: mobile "Layout shift culprits" attributes 0.153 of 0.161 to the site footer.
- Code cause: components/MediaImage.jsx reserves aspect ratio only when dimensions are
  known. The KNOWN_IMAGE_SIZES map covers the 14 raster files in public/assets/images,
  but: (a) app/post/create probes dimensions asynchronously — submitting before the
  probe's onload stores w/h = 0; (b) posts created through other paths and external-host
  images (i.ibb.co/R2) often carry no dimensions. Unknown-dimension images render in a
  1:1 placeholder and reclassify after decode (MediaImage.jsx:44-49, 84), growing or
  shrinking and shoving everything below — the footer accumulates the total.
  Feed skeletons (app/page.jsx, minHeight 320) also underestimate real image-post cards.
- Fix: await dimension probes at submit in /post/create; use a 4/3 reserve (closer to
  typical photo ratios than 1:1) for unknown-dimension compact previews; raise skeleton
  reserve height.

### C2 [High] LCP image is lazily loaded without fetchpriority (mobile load delay 1,990ms)
- Evidence: "LCP request discovery" on both form factors; mobile LCP breakdown shows
  1,990ms resource load delay. The main CSS chunk (36.5 KiB) also render-blocks (~280ms mobile).
- Code cause: components/PostCard.jsx:569 passes priority only to a single-image post at
  index 0; the multi-image grid branch never passes priority. If the first post is
  text/video/multi-image, the first actual image receives no priority.
- Fix: pass priority to the first media-bearing post in the feed (including a
  multi-image grid's first cell).

### C3 [Medium] BenSenHandwriting.ttf dominates the critical request chain
- Evidence: network dependency tree max critical-path latency 1,878ms (desktop) /
  2,351ms (mobile), ending at /fonts/BenSenHandwriting.ttf (92.8 KiB transferred).
- Mitigations already present: font-display: swap, Bengali-only unicode-range
  (app/globals.css:13-20), deliberately no preload (app/layout.jsx:53).
  File is 251,492 bytes and ships the full glyph set.
- Fix: subset to Bengali + danda and/or convert TTF -> WOFF2 (keep TTF fallback);
  re-verify Bengali rendering on web and in the Android WebView assets.

### C4 [Medium] Feed images larger than displayed — ~109 KiB desktop / ~85 KiB mobile savings
- Evidence: 1797797993531.jpg served 750w q75 = 120.0 KiB; displayed 460x259 (desktop).
  PSI estimates ~68.5 KiB from compression alone; a second avatar-url post image shows
  the same pattern (22.6 KiB for a small display size).
- Code cause: MediaImage default sizes="(max-width: 680px) 100vw, 672px"
  (MediaImage.jsx:117) exceeds the real feed column (app-shell center is capped at
  650px minus card padding, app/globals.css:203-208, and narrower under 1050px).
- Fix: breakpoint-accurate sizes values; consider quality 65 for feed photos.

### C5 [Medium] Desktop Accessibility 97 — undersized touch targets; legal links duplicated
- Evidence: desktop tap-target audit fails 8 links (Privacy/Cookies/Terms/More, twice).
- Code cause: the legal set renders twice on desktop homepage — components/Sidebar.jsx
  FOOTER_LINKS (rail; hidden <=680px) plus components/SiteFooter.jsx (11.5px text,
  gap-x-1.5). Mobile passes because the rail is hidden.
- Fix: render the footer link row only when the rail is hidden (or drop one set);
  give links >=24px target height with padding and larger gaps.

### C6 [Low] SEO 92 — "More" links have non-descriptive text (x2)
- Evidence: /legal/more flagged twice on both form factors. The footer already sets an
  aria-label (SiteFooter.jsx), but the SEO audit reads visible text.
- Fix: change the visible label in both sets (e.g. "Legal & help" / "More legal pages").

### C7 [Low, unscored] Legacy JavaScript ~14.1 KiB despite modern browserslist
- Evidence: polyfill signatures for Array.prototype.at/flat/flatMap, Object.fromEntries,
  Object.hasOwn, String.prototype.trimStart/trimEnd in the main chunk, while
  package.json targets chrome/edge/firefox >= 107, safari >= 16.
- Fix: identify the owning dependency via treemap before changing anything.

### C8 [Low, unscored] Unused CSS/JS; render-blocking CSS; unused preconnect
- ~27-28 KiB of the 35 KiB CSS and ~25.9 KiB of a 71.8 KiB JS chunk are unused on the
  homepage; app/globals.css is a single 3,408-line global stylesheet.
  The i.ibb.co preconnect (app/layout.jsx:62) is unused during initial load.
- Fix (later, carefully): split/defer non-critical CSS; reassess preconnect. Watch for FOUC.

## 3. Unverified observations (need interactive/device confirmation)

- U1: 3 non-composited animations flagged — pageIn/reveal keyframes animate filter: blur;
  check low-end Android jank visually.
- U2: 2 long main-thread tasks on both reports — likely hydration; confirm composer typing responsiveness.
- U3: Static /bugbee fetch showed feed shell with "Recent notifications: No notifications yet";
  cannot confirm this is the Bug Tester account's true state interactively.
- U4: External-host post images (i.ibb.co/R2) likely contribute to C1 beyond seeded assets.
- U5: The mobile app-download popup fix deployed after this PSI capture; needs real-device check.

## 4. Coverage matrix — routes in codebase (27)

Interaction status for every route below: UNTESTED interactively (no browser available).
Only "/" has automated PSI coverage and a static fetch.

/, /account, /bugbee, /dashboard, /explore, /friends, /get-app, /legal/[doc],
/login, /logs, /marketplace, /marketplace/[id], /marketplace/new, /messages,
/messages/[id], /notifications, /post/[id], /post/create, /profile, /profile/[username],
/reels, /reels/create, /register, /search, /settings, /typography

## 5. Feature checklist — NOT tested (explicitly unverified, not passed)

- /bugbee auto-login arriving at Home Feed as Bug Tester (interactive)
- All four Friends tabs (Requests/Sent labels confirmed in code) and relationship states
- Profile inspection; add/confirm/remove friend flows
- Create/edit/delete post; comments; reactions; share flow
- Messaging send/receive and realtime behaviour; notifications panel contents
- Reels playback and creation; Search results and empty states
- Settings changes (theme, font size, audience, privacy/anonymous mode, password,
  notification preferences, session management)
- Photo/video/avatar/reel uploads; login, signup, OTP, password change
- Responsive behaviour at tablet widths (only PSI desktop/mobile emulation exists)
- Dark mode; keyboard and screen-reader traversal; Android APK install-over behaviour
- Screenshots: none captured (no interactive browser in audit environment)

## 6. Recommended fix order

1. C1 persist image dimensions (mobile CLS)  2. C2 first-media priority (LCP delay)
3. C5 footer dedupe + target sizes           4. C6 "More" label
5. C3 font subset/WOFF2                      6. C4 image sizes/quality
7. C7/C8 chunk and CSS investigation
Re-run PageSpeed after deployment promotion; judge by mobile CLS and LCP.

## 7. Fix status (implemented 2027-01-03, branch arena/a2290940-merit)

| Item | Status | Commit(s) | Notes |
|------|--------|-----------|-------|
| C1 CLS | Fixed | 181b52a | /post/create awaits dimension probes before submit; unknown-dim compact previews reserve 4:3; feed skeleton minHeight 320->400 |
| C2 LCP priority | Fixed | 41448a4, repaired in eedb930 | Home feed passes priorityMedia for the first image-bearing post; single + grid first cell. (41448a4 lost the const/prop wiring to a parallel-edit race — caught by grep verification, restored in eedb930 before merge.) |
| C3 Font | Fixed | 411c4fc | Bengali subset WOFF2 65KB (was 246KB TTF); cmap + glyph outlines verified identical for all 95 codepoints; TTF kept as fallback src |
| C4 Image sizes | Fixed | eedb930 | Default sizes now calc()-accurate per breakpoint (620px desktop column); feed photos q65 (qualities [65,75] allowed) |
| C5 Footer targets | Fixed | 05e49d8 | Footer legal row hidden >=681px (rail serves desktop); >=24px targets on both sets |
| C6 "More" label | Fixed | 1da435d | Visible label now "Legal & help" in sidebar + footer |
| C7 Legacy JS | Investigated — deferred | — | core-js 3.38.1 runtime is bundled into the main chunk by the framework bundler; not imported by app code (`npm ls core-js` empty) despite the modern browserslist. Unscored ~14KiB; no safe config-only fix identified. Revisit on framework upgrade. |
| C8 Unused CSS/JS | Deferred — by decision | — | Unscored diagnostics. Splitting the global stylesheet risks FOUC/regressions; i.ibb.co preconnect intentionally kept (serves below-fold user images even though unused in the initial load window). |

Verification: `npm run build` passes (all routes); every fix grep-verified in the
final tree. PageSpeed re-run is pending the production deployment of this branch —
judge by mobile CLS (target < 0.1) and LCP load delay. Interactive items in
sections 4-5 remain untested until a browser-capable pass is run.

## 8. Addendum (2027-01-03, branch arena/ab14a544-merit): remaining UI/UX failure causes

Code-evident findings from a read-only sweep after C1-C6 landed. "Confirmed" =
directly evidenced in code; magnitudes flagged unverified where a device/PSI
re-run is required. All items OPEN.

### High
- **R1 Keyboard/screen-reader users cannot open media.** MediaImage's clickable
  wrapper is a `<span role="button">` with no tabIndex/key handler
  (components/MediaImage.jsx, onClick wrapper; 0 onKeyDown in file), and the
  single-video and grid-cell spans in PostCard.jsx:581,590 have the same
  pattern. Viewing a photo / playing a video from the feed is keyboard-impossible.
  Fix: real `<button>` semantics or tabIndex=0 + Enter/Space handler.
- **R2 PostCard lightbox lacks Escape, scroll-lock and focus handling.**
  The media lightbox (PostCard.jsx, `media-lightbox` block) is `role="dialog"
  aria-modal="true"` but has no Escape close, no body scroll lock and no focus
  management — unlike ShareModal, ReactionsModal and the profile lightbox,
  which all implement Escape + scroll lock. Background scrolls behind the
  "modal"; keyboard focus is never moved into or returned from it.

### Medium
- **R3 Reveal-gated visibility.** `.reveal { opacity: 0 }` (globals.css:203)
  until IntersectionObserver fires (components/Reveal.jsx). If hydration fails
  or scripts are blocked, feed content stays invisible (blank page, no-JS).
  Fast scrolling can also reveal cards late (pop-in gaps). Fix: `<noscript>`
  override + timed fallback that adds `is-in` regardless of IO.
- **R4 iOS Safari focus zoom.** All primary inputs are 14-15px
  (header-search 14 via --font-size-14, .field-input 15px globals.css:424,
  .comment-form input 14px :546, .conv-search input 14px :747,
  .chat-input-row input 14.5px :810) — below the 16px threshold, so iPhone
  Safari auto-zooms on every focus. Fix: 16px inputs under `@media (max-width: 680px)`.
- **R5 Feed failure masquerades as an empty feed.** getPosts()
  `.catch(() => null)` falls back to cache then `[]` (app/page.jsx:56-60),
  rendering the "No posts here yet" empty state — indistinguishable from a
  genuinely empty feed, with no error message or retry. A hung snapshot
  likewise leaves the InfinityLoader spinning indefinitely.
- **R6 Raw full-size `<img>` avatars + shared embeds.** Story cards
  (app/page.jsx:314 — not even lazy — and :327) and People-you-may-know photos
  (:380, displayed 160px) load raw avatar files with no optimizer/srcset,
  competing with LCP bandwidth on mobile data. The shared-post embed
  (PostCard.jsx shared-embed block) is a raw `<img>` with no dimension reserve
  (residual CLS) and no optimizer; ShareModal's snapshot also drops
  images/imagesMeta, so shares of multi-image posts embed at most one image.
- **R7 Residual CLS sources (magnitude unverified — needs PSI re-run).**
  (a) Seeded server posts are replaced by live Firebase posts of different
  heights, moving everything below; (b) unknown-dimension *portrait* posts
  reserve 4:3 then reclassify to the 1:1 portrait box at decode;
  (c) font-display swap reflow (smaller after C3); (d) R6 embed images.
- **R8 Sub-44px icon targets cluster.** .post-menu-btn 32px (globals.css:1059),
  .post-hide-btn 30px (:954), .icon-btn 36px on mobile (:333),
  .feed-person-dismiss 24px (:2173, later override wins over the 28px rule).
  All pass the 24px WCAG-AA audit floor but sit below 44px platform guidance —
  mis-taps on the most-used mobile controls.

### Low
- **R9 C4 remainder:** marketplace cards/listings and dashboard thumbnails use
  `<MediaImage fill>` with no sizes (app/marketplace/page.jsx:111,
  app/marketplace/[id]/page.jsx:80, dashboard thumbs) — the 620px desktop
  default candidate is served into ~150-300px displays at q75.
- **R10 Generic alt text:** every post image is alt="Post image" / "Post photo N"
  / "Full post media" (PostCard.jsx:570,603,865) — useless for screen readers.
- **R11 "Create story" card navigates to the user's profile** (app/page.jsx
  fb-story-create Link href=/profile/<username>) — label/action mismatch.
- **R12 Tiny-text cluster:** 46 CSS rules at <=11px; bottom-nav labels 10.5px
  (globals.css:627). Legibility risk for low-vision users.
- **R13 Feed videos `preload="metadata"`** (PostCard.jsx:582,594): every video
  post fetches metadata/first-frame data up front (contrast Reels'
  preload="none"). Data-cost concern on slow connections.
- **R14 Non-composited motion:** pageIn animates `filter: blur()` on every
  route change and every `.reveal` carries `will-change` (PSI flagged 3
  non-composited animations). Reduced-motion users are covered by the global
  kill-switch (globals.css:629).
- **R15 Promo popup one-shot:** FeedAppPopup's 12s auto-hide also writes the
  7-day dismissal, so scrollers who never engaged lose the promo for a week.

Verified NOT problems: global `:focus-visible` outline (globals.css:176);
reduced-motion coverage; `.post-text` overflow-wrap; ReactionSummary is a real
`<button>`; Header nav links carry aria-label + aria-current; hide-post button
is visible at opacity .55 on touch (`@media (hover: none)`); Avatar component
is optimizer-sized; Reels use preload="none".
