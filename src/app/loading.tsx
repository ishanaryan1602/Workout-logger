export default function Loading() {
  return (
    <div data-route-loading="true" role="status" aria-live="polite" className="min-h-[40vh] pt-4 text-sm text-muted">
      <span className="block text-center">Loading page…</span>
    </div>
  );
}
