/** Shown while a page is on its way. */
export default function Loading() {
  return (
    <div role="status" className="grid min-h-[60svh] place-items-center">
      <span className="sr-only">Loading…</span>
      <span
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-black/10 border-t-[#cf4a1c] motion-reduce:animate-none"
      />
    </div>
  );
}
