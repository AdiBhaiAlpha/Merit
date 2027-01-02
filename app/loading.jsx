export default function Loading() {
  return (
    <main className="single-col" aria-label="Loading">
      <div className="grid min-h-[50vh] place-items-center">
        <div className="flex flex-col items-center gap-4">
          <span className="text-[44px] font-extrabold italic tracking-tight text-[var(--g700)]">Merit.</span>
          <span className="cmyk-dots" aria-hidden="true"><i /><i /><i /><i /></span>
        </div>
      </div>
    </main>
  );
}
