'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import RightPanel from '@/components/RightPanel';

const DOCS = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'How Merit. collects, uses and protects your information.',
    sections: [
      ['What we store', 'Your account details (name, username, email or phone), the posts, comments, reactions and messages you create, and your preferences. Data is stored in our Firebase Realtime Database.'],
      ['How we use it', 'To run your account, show your feed and messages, send notifications you enable, and keep the service safe.'],
      ['Your control', 'You can edit your profile and settings anytime, choose post audiences (Public, Friends, Only me), use anonymous mode, or delete your posts.'],
      ['Sharing', 'We do not sell your personal information. Public posts are visible to others on Merit.; friends/only-me posts follow the audience you pick.'],
    ],
  },
  terms: {
    title: 'Terms of Service',
    intro: 'The rules for using Merit.',
    sections: [
      ['Your account', 'You must be at least 13 years old and provide accurate information. Keep your password safe and be responsible for activity on your account.'],
      ['Your content', 'You own what you post and are responsible for it. Do not post illegal, abusive, harassing or misleading content or impersonate others.'],
      ['Community', 'Respect other people, their privacy and their rights. We may remove content or restrict accounts that break these terms.'],
      ['Service', 'Merit. is provided as-is and may be updated or maintained from time to time.'],
    ],
  },
  advertising: {
    title: 'Advertising',
    intro: 'How advertising works on Merit.',
    sections: [
      ['App promotion', 'Merit. may show promotions for its own Android app and web app. These are first-party notices, not third-party ad tracking.'],
      ['Sponsored content', 'If sponsored posts are introduced in future, they will be clearly labelled as sponsored.'],
      ['No sale of data', 'We do not sell your personal data to advertisers.'],
    ],
  },
  'ad-choices': {
    title: 'Ad Choices',
    intro: 'Your choices around ads and promotions.',
    sections: [
      ['Dismissible promos', 'In-app download prompts can be dismissed and will not reappear for a set period.'],
      ['Future ad controls', 'If third-party or personalized ads are ever added, you will be able to manage ad preferences from Settings and opt out where available.'],
      ['Feedback', 'Report any ad or promotion that looks misleading or inappropriate through the post menu.'],
    ],
  },
  cookies: {
    title: 'Cookies Policy',
    intro: 'How Merit. uses cookies and local storage.',
    sections: [
      ['Session cookie', 'A cookie mirrors your login state so protected pages and the native app shell know you are signed in.'],
      ['Local storage', 'Your preferences, theme, saved posts, following list and temporary offline caches are kept in your browser so the app works smoothly.'],
      ['Third parties', 'We do not use advertising or cross-site tracking cookies.'],
      ['Your control', 'Clearing site data in your browser removes cookies and local storage, and signs you out.'],
    ],
  },
  more: {
    title: 'More — Security & Help',
    intro: 'Other documents and safety information.',
    sections: [
      ['Security', 'Passwords are hashed before storage, authentication uses Firebase Auth, and connections use HTTPS. Use a strong unique password and enable email verification when signing up with Google.'],
      ['Data & account', 'You can export your account data from Account Centre and manage saved posts, activity and anonymous mode from Settings.'],
      ['Community standards', 'Be kind, avoid spam and harassment, respect privacy, and do not share others\' personal information without permission.'],
      ['Help', 'For questions about your account, use the in-app settings and account centre. Document last updated: 2026.'],
    ],
  },
};

export default function LegalPage() {
  const params = useParams();
  const key = String(params?.doc || 'privacy');
  const doc = DOCS[key] || DOCS.privacy;

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="min-w-0">
        <h1 className="page-title">{doc.title}</h1>
        <p className="page-sub mb-5">{doc.intro}</p>
        <div className="glass-card grid gap-4">
          {doc.sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="text-[16px] font-bold text-[var(--ink)]">{heading}</h2>
              <p className="mt-1 text-[14.5px] leading-[1.7] text-[var(--ink2)]">{body}</p>
            </section>
          ))}
          <div className="flex flex-wrap gap-3 border-t border-[var(--line)] pt-3 text-[13px] font-semibold">
            {Object.entries(DOCS).map(([k, v]) => (
              <Link key={k} href={`/legal/${k}`} className={k === key ? 'text-[var(--g700)] underline' : 'text-[var(--ink3)] hover:underline'}>{v.title}</Link>
            ))}
          </div>
        </div>
      </main>
      <RightPanel />
    </div>
  );
}
