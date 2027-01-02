/** @type {import('next').NextConfig} */
const isExport = process.env.NEXT_EXPORT === '1';
const isDev = process.env.NODE_ENV === 'development';

const nextConfig = {
  turbopack: { root: process.cwd() },
  ...(isExport ? { output: 'export', trailingSlash: true } : {}),
  images: {
    ...(isExport ? { unoptimized: true } : {}),
    // Optimized variants are immutable (upload URLs are unique per file), so
    // let the optimizer cache them long-term instead of the 60s default.
    minimumCacheTTL: 31536000,
    // 65 for feed photos (audit C4: PSI estimated ~68KiB/image savings vs
    // the q75 default); 75 remains for detail-sensitive contexts.
    qualities: [65, 75],
    // Keep in sync with lib/imageSrc.js (isOptimizableImageSrc).
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ibb.co' },
      { protocol: 'https', hostname: '*.googleusercontent.com' },
      { protocol: 'https', hostname: 'storage.googleapis.com' },
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: '*.r2.dev' },
      { protocol: 'https', hostname: '*.r2.cloudflarestorage.com' },
    ],
  },
  ...(!isExport
    ? {
        async redirects() {
          return [
            { source: '/home', destination: '/', permanent: true },
            { source: '/feed', destination: '/', permanent: true },
            { source: '/newsfeed', destination: '/', permanent: true },
            { source: '/update-profile', destination: '/settings', permanent: true },
            { source: '/edit-profile', destination: '/settings', permanent: true },
            { source: '/chat', destination: '/messages', permanent: true },
            { source: '/auth', destination: '/login', permanent: true },
            { source: '/signup', destination: '/register', permanent: true },
            { source: '/download', destination: '/get-app', permanent: true },
            { source: '/download/merit-android.apk', destination: 'https://github.com/AdiBhaiAlpha/Merit/releases/download/v1.1.8/Merit-Android.apk', permanent: true },
          ];
        },
        async headers() {
          return [
            {
              source: '/downloads/:file*.apk',
              headers: [
                { key: 'Content-Type', value: 'application/vnd.android.package-archive' },
                { key: 'Content-Disposition', value: 'attachment; filename="Merit-Android.apk"' },
                { key: 'X-Content-Type-Options', value: 'nosniff' },
              ],
            },
            {
              source: '/assets/:path*',
              headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
            },
            {
              source: '/:path*',
              headers: [
                { key: 'X-Content-Type-Options', value: 'nosniff' },
                { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
                // --- Security headers (Lighthouse "Best Practices") ---
                // HSTS: force HTTPS for 2 years (incl. subdomains).
                { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
                // COOP isolates the browsing context group; `allow-popups` is
                // required so Firebase Auth's Google sign-in popup keeps working.
                { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
                // Clickjacking: never allow framing by other origins (the CSP
                // frame-ancestors below carries the same rule).
                { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                { key: 'Permissions-Policy', value: 'payment=(), usb=(), interest-cohort=()' },
                // CSP. `unsafe-inline` for scripts/styles is required by
                // Next.js's own inline flight data on these statically
                // prerendered pages (a strict per-request nonce CSP would
                // force dynamic rendering site-wide and lose CDN caching).
                // External script origins are still pinned to the providers
                // the app actually uses (Firebase/Google reCAPTCHA, Vercel),
                // images/media/connect allow HTTPS hosts because user media
                // and uploads live on third-party storage (ImgBB, R2, …).
                {
                  key: 'Content-Security-Policy',
                  value: [
                    "default-src 'self'",
                    "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://www.google.com https://vercel.live",
                    "style-src 'self' 'unsafe-inline'",
                    "img-src 'self' data: blob: https:",
                    "media-src 'self' blob: https:",
                    "connect-src 'self' https: wss:",
                    "font-src 'self' data:",
                    "frame-src 'self' https://*.firebaseapp.com https://apis.google.com https://accounts.google.com https://www.google.com https://vercel.live",
                    "worker-src 'self' blob:",
                    "manifest-src 'self'",
                    "object-src 'none'",
                    "base-uri 'self'",
                    "form-action 'self'",
                    "frame-ancestors 'self'",
                  ].join('; '),
                },
              ],
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
