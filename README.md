# Merit

A Next.js (App Router) + Tailwind CSS social app, newsfeed, friends, messages,
notifications, profiles, search and settings, in Bangla, with a glassmorphism
("morphy") CMYK-accented design, spring-physics animations and full SVG iconography
(no keyboard emojis).

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the Firebase + ImgBB values
npm run seed                 # optional: push demo users/posts to RTDB
npm run dev                  # http://localhost:3000
```

`npm run build && npm start` runs the production version.
Deploy (temporary production): `vercel --prod` (`vc --prod` works too).

## Routes

| URL | Page |
| --- | --- |
| `/` | নিউজফিড (composer + posts, সব পোস্ট / ফলো করা tabs) |
| `/login`, `/register` | লগইন / রেজিস্টার (+ one-tap demo account `@adi`) |
| `/profile`, `/profile/[username]` | Own profile (redirect) / public profile |
| `/friends` | মানুষজন, follow/unfollow, message shortcut |
| `/messages`, `/messages/[id]` | Conversation list / chat |
| `/notifications` | Reactions, comments, new posts |
| `/settings` | Profile edit, avatar/cover upload, password change, account delete |
| `/search?q=` | Search people + posts |
| `/post/[id]` | Single post page |
| `/explore` | Trending posts (সব / ছবিসহ) |

Legacy paths (`/home`, `/feed`, `/newsfeed`, `/chat`, `/auth`, `/signup`,
`/edit-profile`, …) redirect to the canonical routes, see `next.config.mjs`.

## Data (temporary)

- **Database: Firebase Realtime Database** (REST API in `lib/db.js`), namespaced
  under `deshbook-v1/` so it never collides with other projects in the same
  Firebase instance. If RTDB is unreachable the app falls back to seed data
  (`lib/seed.js`) + localStorage, so the UI never goes blank.
- **Images: ImgBB.** Uploads go through the server proxy `app/api/upload`
  (keeps `IMGBB_API_KEY` server-only) and the returned `i.ibb.co` direct URL is
  stored with the post/user in RTDB.
- **Auth (temporary):** accounts are RTDB records with SHA-256 password hashes;
  the session lives in localStorage. Replace with Firebase Auth before real use.

### Environment variables

```bash
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://<project>-default-rtdb.firebaseio.com
# …optional NEXT_PUBLIC_FIREBASE_* fallbacks…
IMGBB_API_KEY=            # server-only, used by /api/upload
```

On Vercel these must also be added to the project
(`vercel env add NEXT_PUBLIC_FIREBASE_DATABASE_URL production`, etc.) because
`.env.local` is git-ignored and not uploaded.

## Cloudflare (future migration)

The app is currently deployed on Vercel (temporary). To move the *frontend* to
Cloudflare's free tier later, export it as a static site (`output: 'export'`)
and serve it from Cloudflare Pages, RTDB + ImgBB stay external, so nothing in
`lib/db.js` changes except the `/api/upload` proxy becoming a Pages Function.
For a *database* on Cloudflare, D1/KV would replace the RTDB layer behind the
same functions in `lib/db.js`.

## Where things are

- `app/layout.jsx`, header, footer, mobile bottom-nav, PWA install prompt.
- `app/page.jsx`, the feed. `app/template.jsx`, page-transition animation.
- `app/globals.css`, fonts, CMYK palette tokens, glass/morphy styles, keyframes.
- `components/`, Header, Sidebar, RightPanel, PostCard (SVG reactions), Composer,
  Avatar, Reveal (scroll animation), AuthForm, InstallPrompt, BottomNav.
- `components/icons.jsx`, SVG reaction faces (like/love/care/haha/wow/sad/angry).
- `lib/db.js`, Firebase RTDB client · `lib/seed.js`, demo content ·
  `lib/client.js`, session, following, ImgBB upload.
- `public/assets/`, pictures and fonts, served from `/assets/...`.
