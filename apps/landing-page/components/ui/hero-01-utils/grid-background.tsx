/**
 * The home page background: a faint grid with a soft orange glow. It is fixed,
 * so it stays the same behind every section while the page scrolls. The parent
 * needs `isolate` so the -z-10 layer stays in front of the body background.
 */
export default function GridBackground() {
  return (
    <div
      aria-hidden
      className="fixed inset-0 -z-10 h-full w-full bg-white bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px]"
    >
      <div className="absolute top-0 right-0 left-0 -z-10 m-auto h-[310px] w-[310px] rounded-full bg-primary opacity-20 blur-[100px]" />
    </div>
  );
}
