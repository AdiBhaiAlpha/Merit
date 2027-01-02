// Seed content (fallback + first-run RTDB seeding). Images reuse the
// original project's local assets so the feed works fully offline.

// Only demo posts are kept as fallback content; user accounts are real (RTDB only).
const t = (iso) => Date.parse(iso);

export const SEED_POSTS = [
  {
    id: 'seed-1', authorId: 'seed-chitron', authorName: 'Chitron Bhattacharjee', username: 'chitron',
    avatar: '/assets/images/avatar-url-1797870829822.png',
    text: 'Updated profile photo', image: '/assets/images/avatar-url-1797870829822.png', imageWidth: 300, imageHeight: 300,
    createdAt: t('2026-12-21T22:33:51+06:00'), reactions: { hridoy_sarker: 'care', asad: 'love' }, comments: [], shares: 0,
  },
  {
    id: 'seed-2', authorId: 'seed-shourov', authorName: 'shourov', username: 'shourov', avatar: '/assets/avatars/pfp-5.jpg',
    text: 'Good luck for Merit.', image: '', createdAt: t('2026-12-21T22:05:41+06:00'),
    reactions: {}, comments: [], shares: 0,
  },
  {
    id: 'seed-3', authorId: 'seed-hridoy', authorName: 'Hridoy Sarker', username: 'hridoy_sarker',
    avatar: '/assets/images/avatar-url-1797833681665.png',
    text: 'Had a really nice day today. Best wishes to everyone!', image: '/assets/images/avatar-url-1797833681665.png', imageWidth: 512, imageHeight: 512,
    createdAt: t('2026-12-21T12:14:45+06:00'),
    reactions: { chitron: 'like', asad: 'care', faisal64: 'haha', shourov: 'love', adi: 'wow' },
    comments: [{ id: 'seed-c1', authorName: 'Chitron', username: 'chitron', text: 'What a beautiful day!', createdAt: t('2026-12-21T12:20:00+06:00') }],
    shares: 1,
  },
  {
    id: 'seed-4', authorId: 'seed-asad', authorName: 'Asaduzzaman', username: 'asad',
    avatar: '/assets/images/avatar-url-1797828048351.jpg',
    text: 'Updated profile photo', image: '/assets/images/avatar-url-1797828048351.jpg', imageWidth: 300, imageHeight: 512,
    createdAt: t('2026-12-21T10:40:52+06:00'),
    reactions: { chitron: 'like', hridoy_sarker: 'love', faisal64: 'care', mansur: 'like', armubin: 'haha', shourov: 'love', adi: 'like' },
    comments: [], shares: 0,
  },
  {
    id: 'seed-5', authorId: 'seed-faisal', authorName: 'Faisal Hasan Hridoy', username: 'faisal64',
    avatar: '/assets/images/avatar-url-1797824545754.jpg',
    text: 'Updated profile photo', image: '/assets/images/avatar-url-1797824545754.jpg', imageWidth: 374, imageHeight: 512,
    createdAt: t('2026-12-21T09:42:28+06:00'),
    reactions: { asad: 'love', hridoy_sarker: 'like', chitron: 'care', adi: 'like', shourov: 'wow' },
    comments: [], shares: 0,
  },
  {
    id: 'seed-6', authorId: 'seed-mobin', authorName: 'A R Mobin', username: 'armubin',
    avatar: '/assets/images/avatar-url-1797842378874.jpg',
    text: 'The APK file has arrived too. Merit.: people of the country, on a local platform.',
    image: '/assets/images/1797848209556.jpg', imageWidth: 1079, imageHeight: 604,
    createdAt: t('2026-12-21T20:29:02+06:00'),
    reactions: { mansur: 'love', chitron: 'like', adi: 'care' },
    comments: [{ id: 'seed-c2', authorName: 'Mansur Ali Sheikh', username: 'mansur', text: 'Congratulations!', createdAt: t('2026-12-21T20:35:00+06:00') }],
    shares: 2,
  },
  {
    id: 'seed-7', authorId: 'seed-mansur', authorName: 'Mansur Ali Sheikh', username: 'mansur',
    avatar: '/assets/images/avatar-url-1797777281856.jpg',
    text: 'I love the world, I love the world becoming free.', image: '',
    createdAt: t('2026-12-21T14:59:12+06:00'),
    reactions: { armubin: 'love', chitron: 'like' }, comments: [], shares: 0,
  },
  {
    id: 'seed-8', authorId: 'seed-chitron', authorName: 'Chitron Bhattacharjee', username: 'chitron',
    avatar: '/assets/images/avatar-url-1797870829822.png',
    text: 'I built a local social media platform, Merit.', image: '/assets/images/1797797993531.jpg', imageWidth: 1920, imageHeight: 1080,
    createdAt: t('2026-12-20T20:29:02+06:00'),
    reactions: { adi: 'love', shourov: 'like', mansur: 'care', armubin: 'like', hridoy_sarker: 'wow', asad: 'like', faisal64: 'love', chitron: 'like', 'seed-x': 'haha', 'seed-y': 'like' },
    comments: [], shares: 3,
  },
];
