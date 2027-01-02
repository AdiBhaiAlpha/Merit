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
import SiteFooter from '@/components/SiteFooter';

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
  // NOTE: deliberately no preload of BenSenHandwriting.ttf. Its @font-face is
  // unicode-range-limited to Bengali, so browsers download it lazily only when
  // Bengali text actually renders. An eager preload forced the 246 KB font
  // onto every page (including all-Latin ones) in the critical path.
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Avatars/post images are hosted on ImgBB; warming the connection
            up front speeds up the many small images in the feed. */}
        <link rel="preconnect" href="https://i.ibb.co" />
        <link rel="dns-prefetch" href="https://i.ibb.co" />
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
        <SiteFooter />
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
