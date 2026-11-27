export default function Loading() {
  return (
    <div data-route-loading="true" role="status" aria-live="polite" className="min-h-[40vh] pt-4 text-sm text-muted">
      <span className="sr-only">Loading page…</span>
    </div>
  );
}
