import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="grid min-h-[70svh] place-items-center px-6 py-16 font-sans text-[#1b1522]">
      <section className="w-full max-w-md rounded-3xl border border-black/10 bg-white p-8 text-center">
        <p className="font-mono text-xs tracking-[0.08em] text-[#b8401a] uppercase">404</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-sm leading-6 text-[#6f6975]">
          The link may be old, or the page may have been removed.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#1b1522] text-sm font-semibold text-white! transition hover:bg-[#362e40]"
        >
          Go to your dashboard
        </Link>
      </section>
    </main>
  );
}
