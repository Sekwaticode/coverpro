"use client";

// Shared with apps/freelancer-dashboard/app/_components/contracts/pro-cancellation-panel.tsx (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useState } from "react";
import type { ContractDispute } from "./dispute-panel";

export type ContractCancellationInfo = {
  contractId: string;
  /** API status: PENDING | ACTIVE | COMPLETED | CANCELLED */
  apiStatus: string;
  /** Not yet released to the pro: what a cancellation refunds to the client. */
  refundable: number;
  escrowEnabled: boolean;
  cancellation: { reason: string | null; at: string | null } | null;
  cancellationRequest: {
    id: string;
    reason: string;
    createdAt: string;
    refundFee: number | null;
  } | null;
  /** TradeSafe's fee for the refund, once cancelled, and who pays it. */
  refundFee: { payer: "CLIENT" | "PRO"; amount: number } | null;
  dispute: ContractDispute | null;
};

const rand = (value: number) =>
  `R${value.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * Pro side of cancellation: cancel directly, or accept/decline the client's request.
 * Cancelling refunds whatever is still in escrow to the client; paid milestones stay paid.
 * Whoever wanted to cancel pays TradeSafe's refund fee, shown before they confirm.
 */
export function ProCancellationPanel({
  info,
  scope,
  onChanged,
}: {
  info: ContractCancellationInfo;
  scope?: "agency";
  onChanged: () => Promise<unknown>;
}) {
  const { getToken } = useAuth();
  const [mode, setMode] = useState<"cancel" | "decline" | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // What cancelling costs the pro. Null until it's known: they can't confirm before that.
  const [fee, setFee] = useState<number | null>(null);

  const startCancel = async () => {
    setMode("cancel");
    setError("");
    setFee(null);
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${info.contractId}/refund-fee?role=freelancer${scope ? `&scope=${scope}` : ""}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setFee(result.data.amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  const call = async (path: string, body: Record<string, unknown> = {}) => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${info.contractId}${path}?role=freelancer${scope ? `&scope=${scope}` : ""}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      await onChanged();
      setMode(null);
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const refundText =
    info.escrowEnabled && info.refundable > 0
      ? `${rand(info.refundable)} still in escrow will be refunded to the client.`
      : "The client will be refunded anything still in escrow.";

  if (info.apiStatus === "CANCELLED") {
    return (
      <section className="rounded-2xl border border-black/8 bg-[#f6f3f0] p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#5f5b57]">
          <Icon icon="solar:close-circle-linear" width="18" />
          Contract cancelled{info.cancellation?.at ? ` on ${info.cancellation.at}` : ""}
        </p>
        {info.cancellation?.reason && (
          <p className="mt-2 text-xs leading-5 text-[#6f6975]">Reason: {info.cancellation.reason}</p>
        )}
        <p className="mt-2 text-xs leading-5 text-[#6f6975]">
          Milestones you were already paid for stay paid.
        </p>
        {info.refundFee && (
          <p className="mt-2 text-xs leading-5 text-[#6f6975]">
            {info.refundFee.payer === "PRO"
              ? `You cover TradeSafe's ${rand(info.refundFee.amount)} refund fee. It comes off your next bookings.`
              : `The client covered TradeSafe's ${rand(info.refundFee.amount)} refund fee.`}
          </p>
        )}
      </section>
    );
  }

  if (info.apiStatus !== "ACTIVE" && info.apiStatus !== "PENDING") return null;

  const request = info.cancellationRequest;

  return (
    <section>
      {request ? (
        <div className="rounded-2xl border border-[#ebd9b0] bg-[#fdf6e6] p-5">
          <p className="text-sm font-semibold text-[#7d6420]">The client asked to cancel</p>
          <p className="mt-1 text-xs leading-5 text-[#6f6b66]">Reason: {request.reason}</p>
          <p className="mt-1 text-xs leading-5 text-[#6f6b66]">
            If you accept, the contract ends. {refundText}
            {request.refundFee
              ? ` The client pays TradeSafe's ${rand(request.refundFee)} refund fee, not you.`
              : " This costs you nothing."}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setMode("decline")}
              className="h-9 cursor-pointer rounded-full border border-black/10 bg-white px-3 text-xs font-semibold disabled:opacity-50"
            >
              Decline
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm("Accept the cancellation and refund the client's unreleased escrow?")) {
                  void call(`/cancellation-requests/${request.id}/accept`);
                }
              }}
              className="h-9 cursor-pointer rounded-full bg-[#1b1522] px-3 text-xs font-semibold text-white disabled:opacity-50"
            >
              {busy ? "Working…" : "Accept & refund client"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-black/8 p-5 sm:flex-row sm:items-center">
          <p className="text-xs leading-5 text-[#6f6975]">
            Can&apos;t continue with this contract? Cancelling ends it immediately. {refundText}
          </p>
          <button
            type="button"
            onClick={() => void startCancel()}
            className="h-9 shrink-0 cursor-pointer rounded-full border border-black/10 px-3 text-xs font-semibold text-[#a65050] hover:bg-[#fff0ee]"
          >
            Cancel contract
          </button>
        </div>
      )}
      {error && !mode && <p className="mt-3 text-xs text-[#a65050]">{error}</p>}

      {mode && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setMode(null);
          }}
        >
          <div className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold">
              {mode === "cancel" ? "Cancel this contract?" : "Decline the cancellation?"}
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#6f6975]">
              {mode === "cancel"
                ? `The contract ends now. ${refundText} Milestones you were already paid for stay paid.`
                : "The contract continues. Let the client know why (optional)."}
            </p>
            {mode === "cancel" && fee === null && !error && (
              <p className="mt-3 text-xs text-[#6f6975]">Checking TradeSafe&apos;s refund fee…</p>
            )}
            {mode === "cancel" && fee !== null && fee > 0 && (
              <p className="mt-3 rounded-xl bg-[#fdf6e6] px-4 py-3 text-xs leading-5 text-[#6f6b66]">
                <span className="font-semibold">You pay TradeSafe&apos;s {rand(fee)} refund fee.</span>{" "}
                It comes off your next bookings, at most 20% of each. Is the client the problem? Go
                back and open a dispute instead.
              </p>
            )}
            <textarea
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={1000}
              placeholder={mode === "cancel" ? "Why are you cancelling?" : "Message to the client"}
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
                onClick={() => setMode(null)}
                className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold disabled:opacity-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={busy || (mode === "cancel" && (fee === null || text.trim().length < 10))}
                onClick={() =>
                  void (mode === "cancel"
                    ? call("/cancel", { reason: text.trim(), refundFee: fee })
                    : call(`/cancellation-requests/${request!.id}/decline`, { note: text.trim() }))
                }
                className={`h-10 cursor-pointer rounded-full px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${mode === "cancel" ? "bg-[#a65050]" : "bg-[#1b1522]"}`}
              >
                {busy ? "Working…" : mode === "cancel" ? "Cancel & refund client" : "Decline request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
