// Shown the moment a menu link is clicked, while the server is still reading
// the data - without it the old page just sits there and the click seems lost.
export default function AdminLoading() {
  return (
    <div role="status" aria-label="Loading">
      <p className="mb-4 text-sm font-bold text-muted">Loading...</p>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-border" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 w-full animate-pulse rounded-2xl border border-border bg-surface" />
        ))}
      </div>
    </div>
  );
}
