'use client';
import { useParams, usePathname } from 'next/navigation';
import ChatPane from '@/components/ChatPane';

export default function ConversationPage() {
  const params = useParams();
  const pathname = usePathname();
  const id = (params?.id && params.id !== '_')
    ? String(params.id)
    : decodeURIComponent((pathname || '').split('/').filter(Boolean)[1] || '');
  return (
    <main className="messages-shell messages-shell-single">
      <section className="glass-card messages-right" aria-label="Chat">
        <ChatPane otherUsername={id} showBack />
      </section>
    </main>
  );
}
