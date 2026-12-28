'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getSession } from '@/lib/client';

export default function MyProfileRedirect() {
  const router = useRouter();
  useEffect(() => {
    const s = getSession();
    router.replace(s ? `/profile/${s.username}` : `/login?next=${encodeURIComponent('/profile')}`);
  }, [router]);
  return (
    <main className="single-col"><div className="skeleton" /><p className="mt-3 text-center text-[13px] font-semibold text-[var(--ink3)]">Going to your profile...</p></main>
  );
}
