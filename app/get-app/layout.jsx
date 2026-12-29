export const metadata = {
  title: 'Download Merit for Android & Web',
  description: 'Download the official Merit Android APK (v1.1.0, Android 5.0+) or install Merit as a web app on iPhone, iPad, Windows, macOS, and Linux.',
  alternates: { canonical: '/get-app' },
  openGraph: {
    title: 'Download Merit App · Merit.',
    description: 'Download the official Merit Android APK (v1.1.0, Android 5.0+) or install Merit as a web app on your device.',
    url: 'https://merit.asf.run/get-app',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Download Merit App · Merit.',
    description: 'Download the official Merit Android APK (v1.1.0, Android 5.0+) or install Merit as a web app on your device.',
  },
};

const appJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'MobileApplication',
  name: 'Merit',
  applicationCategory: 'SocialNetworkingApplication',
  operatingSystem: 'Android 5.0+',
  softwareVersion: '1.1.0',
  fileSize: '35.1 MiB',
  url: 'https://merit.asf.run/get-app',
  downloadUrl: 'https://github.com/AdiBhaiAlpha/Merit/releases/download/v1.1.0/Merit-Android.apk',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export default function GetAppLayout({ children }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(appJsonLd) }}
      />
      {children}
    </>
  );
}
