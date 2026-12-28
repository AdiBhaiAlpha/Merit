export default function Loading() {
  return (
    <main className="single-col grid gap-4" aria-label="Loading">
      <div className="skeleton" style={{ minHeight: 120 }} />
      <div className="skeleton" />
      <div className="skeleton" />
    </main>
  );
}
