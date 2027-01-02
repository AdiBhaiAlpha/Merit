'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

// The website footer (brand line + legal links) belongs to the homepage
// only. It must not appear on profile, messages, settings or any other
// in-app screen.
export default function SiteFooter() {
  const pathname = usePathname();
  if (pathname !== '/') return null;

  const links = [
    ['privacy', 'Privacy'],
    ['terms', 'Terms'],
    ['advertising', 'Advertising'],
    ['ad-choices', 'Ad Choices'],
    ['cookies', 'Cookies'],
    ['more', 'More', 'More Merit legal, help and policy pages'],
  ];

  return (
    <footer className="pb-24 pt-4 text-center text-[12px] text-[var(--ink3)] min-[681px]:pb-6">
      <div>Merit. · 2026 · Connecting people with people</div>
      <div className="site-footer-links mt-1 flex flex-wrap justify-center gap-x-1.5 gap-y-1 text-[11.5px]">
        {links.map(([slug, label, ariaLabel], i) => (
          <span key={slug}>{i > 0 && <span aria-hidden="true">· </span>}<Link href={`/legal/${slug}`} className="hover:underline" aria-label={ariaLabel}>{label}</Link></span>
        ))}
      </div>
    </footer>
  );
}
