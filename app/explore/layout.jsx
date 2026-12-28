export const metadata = {
  title: 'Explore Trending Posts',
  description: 'Discover popular public posts, photos, and community updates shared by people on Merit.',
  alternates: { canonical: '/explore' },
  openGraph: {
    title: 'Explore Trending Posts · Merit.',
    description: 'Discover popular public posts, photos, and community updates shared by people on Merit.',
    url: 'https://merit.asf.run/explore',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Explore Trending Posts · Merit.',
    description: 'Discover popular public posts, photos, and community updates shared by people on Merit.',
  },
};

export default function ExploreLayout({ children }) {
  return children;
}
