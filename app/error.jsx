'use client';

export default function ErrorPage({ error, reset }) {
  return (
    <main className="auth-wrap">
      <div className="glass-card auth-card text-center" role="alert">
        <h1 className="text-[24px] font-extrabold text-[var(--g900)]">Something went wrong</h1>
        <p className="mt-2 text-[14px] text-[var(--ink3)]">{error?.message || 'An unexpected error occurred.'}</p>
        <button className="primary-btn mt-5" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
