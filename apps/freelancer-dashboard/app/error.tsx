"use client";

import { useEffect } from "react";

/** Shown when a page crashes, instead of a blank screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <main className="grid min-h-[70svh] place-items-center px-6 py-16 font-sans text-[#1b1522]">
      <section role="alert" className="w-full max-w-md rounded-3xl border border-black/10 bg-white p-8 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-[#6f6975]">
          This page couldn&apos;t be shown. Please try again. If it keeps happening, write to hello@coverpro.co.za.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-xs text-[#6f6975]">Error code: {error.digest}</p>
        )}
        <button
          type="button"
          onClick={reset}
          className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#1b1522] text-sm font-semibold text-white transition hover:bg-[#362e40]"
        >
          Try again
        </button>
      </section>
    </main>
  );
}
