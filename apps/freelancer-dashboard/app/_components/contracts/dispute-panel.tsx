"use client";

// Same file in the client, freelancer and agency dashboards (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useState } from "react";
import { DisputeEvidence } from "./dispute-evidence";

export type ContractDispute = {
  id: string;
  kind: string;
  openedByRole: string;
  reason: string;
  createdAt: string;
  canWithdraw: boolean;
};

/** Open a dispute on an active contract, or see (and withdraw) the one that is open. */
export function DisputePanel({
  contractId,
  active,
  dispute,
  side,
  scope,
  onChanged,
}: {
  contractId: string;
  active: boolean;
  dispute: ContractDispute | null;
  side: "client" | "pro";
  scope?: "agency";
  onChanged: () => Promise<unknown>;
}) {
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const call = async (path: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${contractId}/disputes${path}?role=${side === "client" ? "client" : "freelancer"}${scope ? `&scope=${scope}` : ""}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setOpen(false);
      setReason("");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!active) return null;

  const mine = dispute?.openedByRole === (side === "client" ? "CLIENT" : "PRO");
  const other = side === "client" ? "pro" : "client";

  return (
    <div className="mt-4">
      {dispute ? (
        <div className="rounded-xl border border-[#e3c4c0] bg-[#fff5f3] p-4">
          <p className="flex items-center gap-2 text-xs font-semibold text-[#9a4d45]">
            <Icon icon="solar:shield-warning-linear" width="18" />
            {dispute.kind === "REFUND"
              ? "CoverPro is arranging a refund"
              : mine
                ? "You opened a dispute"
                : `The ${other} opened a dispute`}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#6f6975]">
            CoverPro is looking into it and will update you both here. Submitted work isn&apos;t
            approved automatically in the meantime. Reason: {dispute.reason}
          </p>
          {mine && dispute.canWithdraw && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void call(`/${dispute.id}/withdraw`)}
              className="mt-3 h-9 cursor-pointer rounded-full border border-black/10 bg-white px-3 text-xs font-semibold disabled:opacity-50"
            >
              {busy ? "Withdrawing…" : "Withdraw dispute"}
            </button>
          )}
          <DisputeEvidence
            contractId={contractId}
            disputeId={dispute.id}
            side={side}
            scope={scope}
          />
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-5 text-[#6f6975]">
            Can&apos;t agree with the {other}? Open a dispute and CoverPro will step in.
          </p>
          <button
            type="button"
            onClick={() => {
              setError("");
              setOpen(true);
            }}
            className="h-9 shrink-0 cursor-pointer rounded-full border border-black/10 px-3 text-xs font-semibold hover:bg-black/3"
          >
            Open a dispute
          </button>
        </div>
      )}
      {error && !open && (
        <p className="mt-3 text-xs text-[#a65050]" role="alert">
          {error}
        </p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispute-title"
            className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h3 id="dispute-title" className="text-lg font-semibold">
              Open a dispute
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#6f6975]">
              Try to settle it in the chat first. A dispute goes to CoverPro&apos;s team and is
              shared with the {other}. They can see your contract, chat and submitted work, and you can
              add photos and files once it&apos;s open. Money still in escrow stays there unless the client approves
              work or the contract is cancelled.
            </p>
            <textarea
              autoFocus
              aria-label="What went wrong?"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              placeholder="What went wrong, and what outcome do you want?"
              className="mt-4 min-h-28 w-full resize-none rounded-xl border border-black/10 p-3 text-sm outline-none focus:border-[#e8552a]"
            />
            {error && (
              <p
                className="mt-3 rounded-xl bg-[#fff0ee] px-4 py-3 text-xs font-medium text-[#9a4d45]"
                role="alert"
              >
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
                Back
              </button>
              <button
                type="button"
                disabled={busy || reason.trim().length < 10}
                onClick={() => void call("", { reason: reason.trim() })}
                className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Sending…" : "Open dispute"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
