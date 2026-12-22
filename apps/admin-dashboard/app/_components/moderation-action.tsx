"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** A button that asks for a note (when one is needed), then runs a moderation action. */
export function ModerationAction({
  path,
  label,
  title,
  description,
  noteLabel,
  danger,
}: {
  /** e.g. "accounts/<id>/suspend" */
  path: string;
  label: string;
  title: string;
  description: string;
  /** Leave out for actions that don't need an explanation. */
  noteLabel?: string;
  danger?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/moderation/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setOpen(false);
      setNote("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`h-9 cursor-pointer rounded-full border border-black/9 px-3 text-xs font-semibold whitespace-nowrap hover:bg-[#faf7f2] ${danger ? "text-[#9a5953]" : ""}`}
      >
        {label}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-60 grid place-items-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="moderation-title"
            className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 text-left whitespace-normal shadow-2xl"
          >
            <h2 id="moderation-title" className="text-lg font-semibold">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#6f6975]">{description}</p>
            {noteLabel && (
              <label className="mt-4 block text-xs font-semibold">
                {noteLabel}
                <textarea
                  autoFocus
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={2000}
                  className="mt-2 min-h-28 w-full resize-none rounded-xl border border-black/10 p-3 text-sm font-normal outline-none focus:border-[#e8552a]"
                />
              </label>
            )}
            {error && (
              <p className="mt-3 text-xs text-[#9a5953]" role="alert">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || (Boolean(noteLabel) && note.trim().length < 10)}
                onClick={() => void run()}
                className={`h-10 cursor-pointer rounded-full px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${danger ? "bg-[#9a5953]" : "bg-[#1b1522]"}`}
              >
                {busy ? "Working…" : label}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
