/**
 * White page with grey dots that fade out from the centre. Fixed, so it stays
 * put behind every section. The parent needs `isolate` to keep it in view.
 */
export function DotBackground() {
  return (
    <div aria-hidden className="fixed inset-0 -z-10 bg-[var(--page-bg,#fff)]">
      <div className="absolute h-full w-full bg-[radial-gradient(var(--page-dot,#e5e7eb)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:radial-gradient(ellipse_50%_50%_at_50%_50%,#000_70%,transparent_100%)]" />
    </div>
  );
}
