/** @type {import('next').NextConfig} */
const isExport = process.env.NEXT_EXPORT === '1';

const nextConfig = {
  turbopack: { root: process.cwd() },
  ...(isExport ? { output: 'export', trailingSlash: true } : {}),
  images: {
    ...(isExport ? { unoptimized: true } : {}),
    remotePatterns: [{ protocol: 'https', hostname: 'i.ibb.co' }],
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
            { source: '/download/merit-android.apk', destination: 'https://github.com/AdiBhaiAlpha/Merit/releases/download/v1.1.2/Merit-Android.apk', permanent: true },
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
              ],
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
