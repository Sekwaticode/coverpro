"use client";

/** Last resort: the layout itself crashed, so there are no styles or fonts to rely on. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-ZA">
      <body style={{ fontFamily: "Arial, sans-serif", textAlign: "center", padding: "20vh 24px", color: "#1b1522" }}>
        <title>Something went wrong | CoverPro</title>
        <h1>Something went wrong</h1>
        <p>CoverPro couldn&apos;t be shown. Please try again.</p>
        <button
          type="button"
          onClick={reset}
          style={{ padding: "12px 24px", borderRadius: 999, border: 0, background: "#1b1522", color: "#fff", fontSize: 16 }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
