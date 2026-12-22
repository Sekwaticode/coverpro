"use client";

// Same file in the client, freelancer and agency dashboards (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { useState } from "react";
import { createPortal } from "react-dom";

const reasons = [
  ["SCAM", "Scam or fraud"],
  ["OFF_PLATFORM", "Asked to pay outside CoverPro"],
  ["FAKE", "Fake profile or reviews"],
  ["ABUSE", "Abuse or harassment"],
  ["ILLEGAL", "Illegal service"],
  ["OTHER", "Something else"],
] as const;

/** Flags a service, profile or booking to CoverPro's team. */
export function ReportButton({
  targetType,
  targetId,
  label,
  role,
}: {
  targetType: "LISTING" | "FREELANCER" | "AGENCY" | "BOOKING";
  targetId: string;
  label: string;
  role: "client" | "freelancer";
}) {
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/account/reports?role=${role}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ targetType, targetId, reason, details: details.trim() }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setSent(true);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The report could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <span role="status" className="text-xs text-[#6f6975]">
        Reported. Thank you.
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer text-xs font-semibold text-[#6f6975] underline-offset-2 hover:underline"
      >
        {label}
      </button>
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-90 flex items-center justify-center bg-black/35 p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !busy) setOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="report-title"
              className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 text-left text-[#1b1522] shadow-2xl"
            >
              <h3 id="report-title" className="text-lg font-semibold">
                {label}
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#6f6975]">
                Your report is private: the other person isn&apos;t told who sent it.
              </p>
              <label className="mt-4 block text-xs font-semibold">
                Reason
                <select
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm font-normal outline-none"
                >
                  <option value="">Choose one</option>
                  {reasons.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mt-4 block text-xs font-semibold">
                What happened?
                <textarea
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  maxLength={2000}
                  className="mt-2 min-h-28 w-full resize-none rounded-xl border border-black/10 p-3 text-sm font-normal outline-none focus:border-[#e8552a]"
                />
              </label>
              {error && (
                <p className="mt-3 text-xs text-[#a65050]" role="alert">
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
                  disabled={busy || !reason || details.trim().length < 10}
                  onClick={() => void send()}
                  className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? "Sending…" : "Send report"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
