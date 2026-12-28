'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, usePathname, useRouter } from 'next/navigation';
import ChatPane from '@/components/ChatPane';

export default function ConversationPage() {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [narrow, setNarrow] = useState(true);
  const id = (params?.id && params.id !== '_')
    ? String(params.id)
    : decodeURIComponent((pathname || '').split('/').filter(Boolean)[1] || '');

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia('(max-width: 900px)');
    const apply = () => setNarrow(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  // Desktop keeps the global rail + two-panel inbox: open the conversation
  // inside /messages instead of a rail-less full screen.
  useEffect(() => {
    if (mounted && !narrow && id) router.replace(`/messages?chat=${encodeURIComponent(id)}`);
  }, [mounted, narrow, id, router]);

  const screen = (
    <main className="messages-shell messages-shell-single chat-screen-fixed">
      <section className="glass-card messages-right" aria-label="Chat">
        <ChatPane otherUsername={id} showBack />
      </section>
    </main>
  );

  if (!mounted || !narrow) return <main className="single-col"><div className="skeleton" style={{ minHeight: 320 }} /></main>;
  // Portal to <body>: animated/transformed page ancestors would otherwise
  // become the containing block for position:fixed and break the layout.
  return createPortal(screen, document.body);
}
