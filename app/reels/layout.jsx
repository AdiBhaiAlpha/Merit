export const metadata = {
  title: 'Reels — Short Videos',
  description: 'Watch short vertical Reels videos shared by creators on Merit.',
  alternates: { canonical: '/reels' },
  openGraph: {
    title: 'Reels · Merit.',
    description: 'Watch short vertical Reels videos shared by creators on Merit.',
    url: 'https://merit.asf.run/reels',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Reels · Merit.',
    description: 'Watch short vertical Reels videos shared by creators on Merit.',
  },
};

export default function ReelsLayout({ children }) {
  return children;
}
