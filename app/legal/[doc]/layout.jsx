const LEGAL_META = {
  privacy: {
    title: 'Privacy Policy',
    description: 'How Merit collects, uses, stores, and protects your account and social networking information.',
  },
  terms: {
    title: 'Terms of Service',
    description: 'The terms, account rules, and community responsibilities for using Merit.',
  },
  advertising: {
    title: 'Advertising',
    description: 'How Merit handles first-party app promotions and sponsored content policies.',
  },
  'ad-choices': {
    title: 'Ad Choices',
    description: 'Learn how to manage promotional notices and future advertising preferences on Merit.',
  },
  cookies: {
    title: 'Cookies Policy',
    description: 'How Merit uses essential session cookies and browser local storage for app functionality.',
  },
  more: {
    title: 'Security & Help',
    description: 'Security practices, community standards, data export options, and help information for Merit.',
  },
};

export function generateStaticParams() {
  return Object.keys(LEGAL_META).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }) {
  const { doc } = await params;
  const meta = LEGAL_META[doc] || LEGAL_META.privacy;
  const slug = LEGAL_META[doc] ? doc : 'privacy';
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: `/legal/${slug}` },
    openGraph: {
      title: `${meta.title} · Merit.`,
      description: meta.description,
      url: `https://merit.asf.run/legal/${slug}`,
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title: `${meta.title} · Merit.`,
      description: meta.description,
    },
  };
}

export default async function LegalDocLayout({ children, params }) {
  const { doc } = await params;
  const slug = LEGAL_META[doc] ? doc : 'privacy';
  const meta = LEGAL_META[slug];
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Merit', item: 'https://merit.asf.run/' },
      { '@type': 'ListItem', position: 2, name: meta.title, item: `https://merit.asf.run/legal/${slug}` },
    ],
  };
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }}
      />
      {children}
    </>
  );
}
