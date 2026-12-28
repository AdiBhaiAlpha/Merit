import { Suspense } from 'react';
import SignupWizard from '@/components/SignupWizard';

export const metadata = {
  title: 'Create an account',
  description: 'Join Merit to share photos, Reels, and updates, connect with friends, and browse Marketplace.',
  alternates: { canonical: '/register' },
  robots: { index: false, follow: true },
};

export default function RegisterPage() {
  return (
    <main className="auth-wrap">
      <Suspense fallback={<div className="skeleton" style={{ width: '100%', maxWidth: 560, minHeight: 480 }} />}>
        <SignupWizard />
      </Suspense>
    </main>
  );
}
