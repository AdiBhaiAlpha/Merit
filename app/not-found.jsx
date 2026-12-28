import Link from 'next/link';
import { Compass, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="auth-wrap">
      <div className="glass-card auth-card text-center">
        <div className="cmyk-dots justify-center" aria-hidden="true" style={{ display: 'flex' }}><i /><i /><i /><i /></div>
        <h1 className="mt-3 text-[34px] font-extrabold text-[var(--g900)]">404</h1>
        <p className="mt-1 font-semibold text-[var(--ink2)]">This page could not be found.</p>
        <p className="mt-1 text-[13.5px] text-[var(--ink3)]">The link may be wrong, or the page has been moved.</p>
        <div className="mt-5 flex justify-center gap-2.5">
          <Link href="/" className="primary-btn"><Home size={16} /> Go to newsfeed</Link>
          <Link href="/explore" className="chip-btn"><Compass size={16} /> Explore</Link>
        </div>
      </div>
    </main>
  );
}
