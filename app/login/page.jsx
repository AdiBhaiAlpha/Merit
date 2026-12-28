import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';

export const metadata = {
  title: 'Log in',
  description: 'Sign in to your Merit account to connect with friends, view your feed, and send messages.',
  alternates: { canonical: '/login' },
  robots: { index: false, follow: true },
};

export default function LoginPage() {
  return (
    <main className="auth-wrap">
      <Suspense fallback={<div className="skeleton" style={{ width: '100%', maxWidth: 860, minHeight: 420 }} />}>
        <AuthForm />
      </Suspense>
    </main>
  );
}
