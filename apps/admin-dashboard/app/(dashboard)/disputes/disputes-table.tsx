"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, EmptyState, TableShell } from "../../_components/ui";
import { formatCurrency, formatDate } from "../../_components/format";

export interface AdminDispute {
  id: string;
  kind: "DISPUTE" | "REFUND";
  status: "OPEN" | "RESOLVED" | "WITHDRAWN";
  openedByRole: "CLIENT" | "PRO";
  openedByEmail: string;
  reason: string;
  resolution: string | null;
  tradesafeDisputed: boolean;
  createdAt: string;
  resolvedAt: string | null;
  contractId: string;
  contractTitle: string;
  contractStatus: string;
  tradesafeTransactionId: string | null;
  totalAmount: number;
  refundable: number;
}

const STATUS_TONE = { OPEN: "red", RESOLVED: "green", WITHDRAWN: "gray" } as const;

export function DisputesTable({
  disputes,
  footer,
}: {
  disputes: AdminDispute[];
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<AdminDispute | null>(null);
  const [resolution, setResolution] = useState("");
  const [cancelContract, setCancelContract] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const select = (dispute: AdminDispute | null) => {
    setSelected(dispute);
    setResolution("");
    setCancelContract(false);
    setError("");
  };

  const resolve = async () => {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/disputes/${selected.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resolution: resolution.trim(), cancelContract }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      select(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resolve the dispute.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TableShell
        title="Cases"
        description="Select one to see it and record the outcome"
        count={disputes.length}
        footer={footer}
      >
        <table className="w-full min-w-180 border-collapse text-left">
          <thead className="bg-[#fdf9f7] text-[10px] font-semibold tracking-[.08em] text-[#817d79] uppercase">
            <tr>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Contract</th>
              <th className="px-5 py-3">Opened by</th>
              <th className="px-5 py-3 text-right">Still in escrow</th>
              <th className="px-5 py-3">Opened</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {disputes.map((dispute) => (
              <tr key={dispute.id} className="border-t border-black/6 text-xs hover:bg-[#fdf9f7]">
                <td className="px-5 py-4">
                  <Badge
                    label={`${dispute.kind === "REFUND" ? "Refund" : "Dispute"} · ${dispute.status.toLowerCase()}`}
                    tone={STATUS_TONE[dispute.status]}
                  />
                </td>
                <td className="max-w-64 px-5 py-4">
                  <span className="line-clamp-1 font-semibold">{dispute.contractTitle}</span>
                  <span className="line-clamp-1 text-[#76726e]">{dispute.reason}</span>
                </td>
                <td className="px-5 py-4 text-[#76726e]">
                  {dispute.openedByRole === "CLIENT" ? "Client" : "Pro"} · {dispute.openedByEmail}
                </td>
                <td className="px-5 py-4 text-right font-semibold">
                  {formatCurrency(dispute.refundable)}
                </td>
                <td className="px-5 py-4 text-[#8a8682]">{formatDate(dispute.createdAt)}</td>
                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    onClick={() => select(dispute)}
                    className="h-9 cursor-pointer rounded-xl border border-black/9 px-4 text-xs font-semibold hover:bg-[#faf3ef]"
                  >
                    {dispute.status === "OPEN" ? "Resolve" : "View"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!disputes.length && <EmptyState label="No disputes or refund cases." />}
      </TableShell>

      {selected && (
        <div
          className="fixed inset-0 z-60 grid place-items-center bg-black/35 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) select(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dispute-title"
            className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 id="dispute-title" className="text-lg font-semibold">
              {selected.contractTitle}
            </h2>
            <dl className="mt-4 grid gap-3 text-xs">
              {[
                ["Reason", selected.reason],
                ["Opened by", `${selected.openedByRole === "CLIENT" ? "Client" : "Pro"} · ${selected.openedByEmail}`],
                ["Contract", `${selected.contractStatus} · ${selected.contractId}`],
                ["TradeSafe transaction", selected.tradesafeTransactionId ?? "None"],
                ["TradeSafe dispute", selected.tradesafeDisputed ? "Opened" : "Not opened"],
                ["Contract value", formatCurrency(selected.totalAmount)],
                ["Still in escrow", formatCurrency(selected.refundable)],
                ...(selected.resolution ? [["Outcome", selected.resolution]] : []),
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="font-semibold text-[#817d79]">{term}</dt>
                  <dd className="mt-0.5 break-words">{value}</dd>
                </div>
              ))}
            </dl>

            {selected.status === "OPEN" && (
              <>
                <label className="mt-5 block text-xs font-semibold">
                  Outcome (sent to both sides)
                  <textarea
                    value={resolution}
                    onChange={(event) => setResolution(event.target.value)}
                    maxLength={1000}
                    className="mt-2 min-h-24 w-full resize-none rounded-xl border border-black/10 p-3 text-sm font-normal outline-none focus:border-[#e77840]"
                  />
                </label>
                <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#76726e]">
                  <input
                    type="checkbox"
                    checked={cancelContract}
                    onChange={(event) => setCancelContract(event.target.checked)}
                    className="mt-1"
                  />
                  The remaining escrow has been refunded with TradeSafe: also cancel the contract in
                  CoverPro. This doesn&apos;t move any money itself.
                </label>
                {error && (
                  <p className="mt-3 text-xs text-[#9a5953]" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => select(null)}
                className="h-10 cursor-pointer rounded-xl border border-black/10 px-4 text-xs font-semibold disabled:opacity-50"
              >
                Close
              </button>
              {selected.status === "OPEN" && (
                <button
                  type="button"
                  disabled={busy || resolution.trim().length < 10}
                  onClick={() => void resolve()}
                  className="h-10 cursor-pointer rounded-xl bg-[#272624] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? "Saving…" : "Resolve"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
