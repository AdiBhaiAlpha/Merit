'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams, usePathname } from 'next/navigation';
import ChatPane from '@/components/ChatPane';

export default function ConversationPage() {
  const params = useParams();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const id = (params?.id && params.id !== '_')
    ? String(params.id)
    : decodeURIComponent((pathname || '').split('/').filter(Boolean)[1] || '');

  const screen = (
    <main className="messages-shell messages-shell-single chat-screen-fixed">
      <section className="glass-card messages-right" aria-label="Chat">
        <ChatPane otherUsername={id} showBack />
      </section>
    </main>
  );

  // Portal to <body>: animated/transformed page ancestors would otherwise
  // become the containing block for position:fixed and break the layout.
  if (!mounted) return <main className="single-col"><div className="skeleton" style={{ minHeight: 320 }} /></main>;
  return createPortal(screen, document.body);
}
