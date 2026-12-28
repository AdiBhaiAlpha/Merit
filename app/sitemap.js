export const dynamic = 'force-static';

export default function sitemap() {
  const baseUrl = 'https://merit.asf.run';
  const lastModified = new Date('2026-12-27T00:00:00Z');

  return [
    { url: `${baseUrl}/`, lastModified, changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/explore`, lastModified, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/reels`, lastModified, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/marketplace`, lastModified, changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/get-app`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/legal/privacy`, lastModified, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${baseUrl}/legal/terms`, lastModified, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${baseUrl}/legal/advertising`, lastModified, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${baseUrl}/legal/ad-choices`, lastModified, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${baseUrl}/legal/cookies`, lastModified, changeFrequency: 'monthly', priority: 0.2 },
    { url: `${baseUrl}/legal/more`, lastModified, changeFrequency: 'monthly', priority: 0.2 },
  ];
}
