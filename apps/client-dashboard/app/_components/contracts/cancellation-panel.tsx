"use client";

import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useState } from "react";
import type { ClientContract } from "../data/client-data";

const rand = (value: number) =>
  `R${value.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Client side of cancellation: request one (the pro accepts or declines), see/withdraw
 * an open request, or see why a contract was cancelled. TradeSafe's refund fee comes off
 * the refund, so it's shown before they ask.
 */
export function CancellationPanel({
  contract,
  onChanged,
}: {
  contract: ClientContract;
  onChanged: () => Promise<unknown>;
}) {
  const { getToken } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Null until it's known: they can't send the request before that.
  const [fee, setFee] = useState<number | null>(null);

  const start = async () => {
    setOpen(true);
    setError("");
    setFee(null);
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${contract.id}/refund-fee?role=client`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setFee(result.data.amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  const call = async (path: string, body?: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${contract.id}${path}?role=client`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body ?? {}),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      await onChanged();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (contract.status === "Cancelled") {
    return (
      <div className="mt-6 rounded-xl border border-black/8 bg-[#f6f3f0] p-4">
        <p className="flex items-center gap-2 text-xs font-semibold text-[#5f5b57]">
          <Icon icon="solar:close-circle-linear" width="18" />
          Contract cancelled{contract.cancellation?.at ? ` on ${contract.cancellation.at}` : ""}
        </p>
        {contract.cancellation?.reason && (
          <p className="mt-2 text-xs leading-5 text-[#6f6975]">Reason: {contract.cancellation.reason}</p>
        )}
        {contract.escrowEnabled && contract.refundable > 0 && (
          <p className="mt-2 text-xs leading-5 text-[#6f6975]">
            {contract.refundFee
              ? `TradeSafe refunds you ${rand(contract.refundable - contract.refundFee.amount)}: the ${rand(contract.refundable)} still in escrow, less its ${rand(contract.refundFee.amount)} refund fee.`
              : `${rand(contract.refundable)} that was still in escrow is refunded to you by TradeSafe.`}{" "}
            Milestones already paid stay with the pro.
          </p>
        )}
      </div>
    );
  }

  if (contract.status !== "Active" && contract.status !== "Awaiting approval") return null;

  const request = contract.cancellationRequest;

  return (
    <div className="mt-6 border-t border-black/8 pt-5">
      {request ? (
        <div className="rounded-xl border border-[#ebd9b0] bg-[#fdf6e6] p-4">
          <p className="text-xs font-semibold text-[#7d6420]">Cancellation requested</p>
          <p className="mt-1 text-xs leading-5 text-[#6f6975]">
            Waiting for the pro to accept or decline. Reason: {request.reason}
          </p>
          {Boolean(request.refundFee) && (
            <p className="mt-1 text-xs leading-5 text-[#6f6975]">
              If they accept, TradeSafe&apos;s {rand(request.refundFee ?? 0)} refund fee comes off
              your refund.
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void call(`/cancellation-requests/${request.id}/withdraw`)}
            className="mt-3 h-9 cursor-pointer rounded-full border border-black/10 bg-white px-3 text-xs font-semibold disabled:opacity-50"
          >
            {busy ? "Withdrawing…" : "Withdraw request"}
          </button>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <p className="text-[11px] leading-5 text-[#6f6975]">
            Need to stop this contract? Ask the pro to cancel. If they agree, whatever is still in
            escrow{contract.refundable > 0 ? ` (${rand(contract.refundable)})` : ""} is refunded to
            you.
          </p>
          <button
            type="button"
            onClick={() => void start()}
            className="h-9 shrink-0 cursor-pointer rounded-full border border-black/10 px-3 text-xs font-semibold text-[#a65050] hover:bg-[#fff0ee]"
          >
            Request cancellation
          </button>
        </div>
      )}
      {error && !open && <p className="mt-3 text-xs text-[#a65050]">{error}</p>}

      {open && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <div className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold">Request cancellation</h3>
            <p className="mt-2 text-sm leading-6 text-[#6f6975]">
              The pro will be asked to accept. If they do, the contract ends and TradeSafe refunds
              {contract.refundable > 0 ? ` ${rand(contract.refundable)}` : " whatever is"}
              {" still in escrow. Milestones you've already approved stay paid."}
            </p>
            {fee === null && !error && (
              <p className="mt-3 text-xs text-[#6f6975]">Checking TradeSafe&apos;s refund fee…</p>
            )}
            {fee !== null && fee > 0 && (
              <p className="mt-3 rounded-xl bg-[#fdf6e6] px-4 py-3 text-xs leading-5 text-[#6f6b66]">
                <span className="font-semibold">
                  TradeSafe&apos;s {rand(fee)} refund fee comes off your refund, so you get back{" "}
                  {rand(contract.refundable - fee)}.
                </span>{" "}
                Is there a problem with the pro or their work? Go back and open a dispute instead.
              </p>
            )}
            <textarea
              autoFocus
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1000}
              placeholder="Why do you want to cancel?"
              className="mt-4 min-h-28 w-full resize-none rounded-xl border border-black/10 p-3 text-sm outline-none focus:border-[#e8552a]"
            />
            {error && (
              <p className="mt-3 rounded-xl bg-[#fff0ee] px-4 py-3 text-xs font-medium text-[#9a4d45]" role="alert">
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
                Keep contract
              </button>
              <button
                type="button"
                disabled={busy || fee === null || reason.trim().length < 10}
                onClick={() =>
                  void call("/cancellation-requests", { reason: reason.trim(), refundFee: fee }).then((ok) => {
                    if (ok) {
                      setOpen(false);
                      setReason("");
                    }
                  })
                }
                className="h-10 cursor-pointer rounded-full bg-[#a65050] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Sending…" : "Send request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
