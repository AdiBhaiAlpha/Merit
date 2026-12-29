'use client';
import { ImagePlus, LogIn, Smile } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Avatar from './Avatar';
import { useAuthState, useSession } from '@/lib/client';

// Facebook-style trigger: clicking "What's on your mind?" opens the full-page
// Create Post composer at /post/create.
export default function Composer({ onPosted }) {
  const session = useSession();
  const authState = useAuthState();
  const router = useRouter();

  if (authState === 'loading') {
    return (
      <section className="glass-card composer" aria-label="Loading composer">
        <span className="composer-input block" aria-hidden="true" />
      </section>
    );
  }

  if (!session) {
    return (
      <section className="glass-card composer flex items-center justify-between gap-3">
        <p className="text-[14.5px] font-semibold text-[var(--ink2)]">Log in to post. You can see everyone's posts.</p>
        <span className="flex shrink-0 gap-2">
          <Link href="/login?next=%2F" className="primary-btn shrink-0"><LogIn size={16} /> Log in</Link>
          <Link href="/register" className="chip-btn shrink-0">Sign up</Link>
        </span>
      </section>
    );
  }

  const open = () => router.push('/post/create');

  return (
    <div className="glass-card composer">
      <button type="button" onClick={open} className="flex w-full items-center gap-[11px] text-left">
        <Avatar name={session.name} src={session.avatar} size={38} />
        <span className="composer-input flex-1 text-[15px] font-semibold text-[var(--ink3)]">What's on your mind?</span>
      </button>
      <div className="mt-[13px] flex items-center gap-4 border-t border-[var(--line)] pt-3">
        <button type="button" onClick={open} className="pick-image-btn flex items-center gap-2 text-[14px] font-bold text-[var(--ink2)]">
          <ImagePlus size={19} strokeWidth={2.2} /> Add photo
        </button>
        <button type="button" onClick={open} className="flex items-center gap-2 text-[14px] font-bold text-[var(--ink2)] hover:underline">
          <Smile size={19} strokeWidth={2.2} /> Feeling/activity
        </button>
      </div>
    </div>
  );
}
