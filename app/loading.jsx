export default function Loading() {
  return (
    <main className="single-col grid gap-4" aria-label="Loading">
      <div className="skeleton" style={{ minHeight: 90 }} />
      <div className="skeleton" />
      <div className="skeleton" />
      <p className="text-center text-[13px] font-semibold text-[var(--ink3)]">Loading...</p>
    </main>
  );
}
