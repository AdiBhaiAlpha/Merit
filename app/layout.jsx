import './globals.css';
import Link from 'next/link';
import Header from '@/components/Header';
import BottomNav from '@/components/BottomNav';
import InstallPrompt from '@/components/InstallPrompt';
import AppPermissionPrompt from '@/components/AppPermissionPrompt';
import PresenceHeartbeat from '@/components/PresenceHeartbeat';
import ThemeManager from '@/components/ThemeManager';
import NativeBridge from '@/components/NativeBridge';
import PullToRefresh from '@/components/PullToRefresh';
import OfflineSync from '@/components/OfflineSync';
import FeedAppPopup from '@/components/FeedAppPopup';

export const metadata = {
  metadataBase: new URL('https://merit.asf.run'),
  title: { default: 'Merit. — Connect, Share & Stay in Touch', template: '%s · Merit.' },
  description: 'Merit is a social networking platform to connect with friends, share photos, Reels, and updates, and discover communities.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },

      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    siteName: 'Merit.',
    locale: 'en_US',
    url: 'https://merit.asf.run',
    title: 'Merit. — Connect, Share & Stay in Touch',
    description: 'Merit is a social networking platform to connect with friends, share photos, Reels, and updates, and discover communities.',
    images: [{ url: '/icons/icon-512x512.png', width: 512, height: 512, alt: 'Merit. logo' }],
  },
  twitter: {
    card: 'summary',
    title: 'Merit. — Connect, Share & Stay in Touch',
    description: 'Merit is a social networking platform to connect with friends, share photos, Reels, and updates, and discover communities.',
    images: ['/icons/icon-512x512.png'],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'Organization',
                  name: 'Merit.',
                  url: 'https://merit.asf.run',
                  logo: 'https://merit.asf.run/icons/icon-512x512.png',
                },
                {
                  '@type': 'WebSite',
                  name: 'Merit.',
                  url: 'https://merit.asf.run',
                },
              ],
            }),
          }}
        />
        <div className="bg-blobs" aria-hidden="true"><i /><i /><i /><i /></div>
        <Header />
        <PullToRefresh>{children}</PullToRefresh>
        <OfflineSync />
        <footer className="pb-24 pt-4 text-center text-[12px] text-[var(--ink3)] min-[681px]:pb-6">
          <div>Merit. · 2026 · Connecting people with people</div>
          <div className="site-footer-links mt-1 flex flex-wrap justify-center gap-x-1.5 gap-y-1 text-[11.5px]">
            {[['privacy','Privacy'],['terms','Terms'],['advertising','Advertising'],['ad-choices','Ad Choices'],['cookies','Cookies'],['more','More']].map(([slug, label], i) => (
              <span key={slug}>{i > 0 && <span aria-hidden="true">· </span>}<Link href={`/legal/${slug}`} className="hover:underline">{label}</Link></span>
            ))}
          </div>
        </footer>
        <FeedAppPopup />
        <BottomNav />
        <InstallPrompt />
        <AppPermissionPrompt />
        <PresenceHeartbeat />
        <ThemeManager />
        <NativeBridge />
      </body>
    </html>
  );
}
