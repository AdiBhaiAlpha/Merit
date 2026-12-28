export const metadata = {
  title: 'Marketplace — Local Items & Listings',
  description: 'Browse items and listings on Merit Marketplace across Electronics, Mobile Phones, Computers, Fashion, Home & Living, Vehicles, and more.',
  alternates: { canonical: '/marketplace' },
  openGraph: {
    title: 'Marketplace · Merit.',
    description: 'Browse items and listings on Merit Marketplace across Electronics, Mobile Phones, Computers, Fashion, and more.',
    url: 'https://merit.asf.run/marketplace',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Marketplace · Merit.',
    description: 'Browse items and listings on Merit Marketplace across Electronics, Mobile Phones, Computers, Fashion, and more.',
  },
};

export default function MarketplaceLayout({ children }) {
  return children;
}
