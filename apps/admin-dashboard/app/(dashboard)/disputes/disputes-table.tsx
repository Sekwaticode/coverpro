import Link from "next/link";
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
  return (
    <>
      <TableShell
        title="Cases"
        description="Open a case to see the agreement, payments, work, chat and evidence"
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
                  <Link
                    href={`/disputes/${dispute.id}`}
                    className="inline-flex h-9 items-center rounded-xl border border-black/9 px-4 text-xs font-semibold whitespace-nowrap hover:bg-[#faf3ef]"
                  >
                    Open case
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!disputes.length && <EmptyState label="No disputes or refund cases." />}
      </TableShell>
    </>
  );
}
