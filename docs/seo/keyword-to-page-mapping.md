# Merit Keyword-to-Page Mapping & GEO/Privacy Rules

**Primary Domain:** `https://merit.asf.run`  
**Updated:** 2026-12-28

> **Important:** `docs/seo/keywords.json`, `docs/seo/search-queries.json`, and `docs/seo/tag-taxonomy.json` are **research and content-planning libraries**, NOT instructions for keyword stuffing, `meta name="keywords"`, or mass-generated thin archive pages. No search volume or difficulty numbers are fabricated.

## Indexable Public Routes

| Route | Primary Focus | Metadata File | Sitemap Priority | Structured Data |
| --- | --- | --- | --- | --- |
| `/` | Brand, social networking platform, customizable feed | `app/layout.jsx` + canonical in `app/page.jsx` | `1.0` | `Organization`, `WebSite` |
| `/explore` | Trending public posts & photo sharing | `app/explore/layout.jsx` | `0.9` | Inherited `Organization`/`WebSite` |
| `/reels` | Vertical short videos (public Reels only; R2 stays private) | `app/reels/layout.jsx` | `0.8` | Inherited |
| `/marketplace` | Local buying & selling (BDT `৳`, categories, condition) | `app/marketplace/layout.jsx` | `0.8` | Inherited |
| `/get-app` | Official Android APK (`v1.0.0`, `Android 5.0+`) & PWA install | `app/get-app/layout.jsx` | `0.7` | `MobileApplication` (no fake ratings) |
| `/legal/privacy` | Privacy, data storage, anonymous mode | `app/legal/[doc]/layout.jsx` | `0.3` | `BreadcrumbList` |
| `/legal/terms` | Account rules, age 13+, community responsibility | `app/legal/[doc]/layout.jsx` | `0.3` | `BreadcrumbList` |
| `/legal/advertising` | First-party notices, no sale of data | `app/legal/[doc]/layout.jsx` | `0.2` | `BreadcrumbList` |
| `/legal/ad-choices` | Promotional dismiss controls & future ad choices | `app/legal/[doc]/layout.jsx` | `0.2` | `BreadcrumbList` |
| `/legal/cookies` | Essential session cookie & localStorage transparency | `app/legal/[doc]/layout.jsx` | `0.2` | `BreadcrumbList` |
| `/legal/more` | Security practices, data export, community standards | `app/legal/[doc]/layout.jsx` | `0.2` | `BreadcrumbList` |

## Non-Indexable / Private Routes (Protected)

| Route | Protection |
| --- | --- |
| `/account`, `/dashboard`, `/settings`, `/messages`, `/messages/[id]`, `/notifications`, `/friends`, `/logs`, `/profile`, `/post/create`, `/marketplace/new`, `/reels/create` | `robots: { index: false, follow: false }` via `layout.jsx` (+ `proxy.js` auth guard on protected routes + `robots.txt` Disallow for core private dirs) |
| `/login`, `/register` | `robots: { index: false, follow: true }` + `robots.txt` Disallow |
| `/search` | `robots: { index: false, follow: true }` (prevents thin search-parameter duplicate indexing) |
| `/api/*` | `robots.txt` Disallow + Bearer token verification on Reels endpoints |

## GEO / AEO Principles Applied
- Consistent brand naming (`Merit.` / `https://merit.asf.run`) across HTML metadata, JSON-LD, manifest, and legal pages.
- No fake ratings, reviews, user counts, or location claims.
- No `llms.txt` presented as a Google ranking requirement.
- Private Cloudflare R2 Reels storage remains private behind signed playback URLs.
- External verification steps required (no fabricated tokens):
  1. Add Google Search Console verification meta/DNS record and submit `https://merit.asf.run/sitemap.xml`.
  2. Add Bing Webmaster Tools verification, submit `https://merit.asf.run/sitemap.xml`, and optionally configure IndexNow key file when ready.
