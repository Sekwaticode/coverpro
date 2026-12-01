import type { Metadata } from "next";
import { PageHeader } from "../../_components/admin-shell";
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Pagination,
  TableShell,
} from "../../_components/ui";
import { fetchAdmin } from "../../_components/fetch-admin";
import { formatCurrency, formatDate } from "../../_components/format";

const PAGE_SIZE = 20;

export const metadata: Metadata = { title: "Transactions" };

type TransactionType = "ESCROW_PAID" | "EARNING";

interface AdminTransaction {
  id: string;
  type: TransactionType;
  description: string;
  party: string;
  amount: number;
  createdAt: string;
}

const TYPE_LABEL: Record<TransactionType, string> = {
  ESCROW_PAID: "Paid into escrow",
  EARNING: "Milestone approved",
};

const TYPE_TONE: Record<TransactionType, "green" | "blue"> = {
  ESCROW_PAID: "blue",
  EARNING: "green",
};

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const { data, error } = await fetchAdmin<{
    results: AdminTransaction[];
    hasMore: boolean;
  }>(`/admin/transactions?limit=${PAGE_SIZE}&offset=${offset}`);
  const transactions = data?.results ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Money movement"
        title="Transactions"
        description="Every payment into escrow and every approved milestone, newest first."
      />
      {error && <ErrorBanner message={error} />}
      <TableShell
        title="Transaction ledger"
        description="Amounts are before fees"
        count={transactions.length}
        footer={
          <Pagination
            offset={offset}
            limit={PAGE_SIZE}
            count={transactions.length}
            hasMore={data?.hasMore ?? false}
            basePath="/transactions"
          />
        }
      >
        <table className="w-full min-w-180 border-collapse text-left">
          <thead className="bg-[#fdf9f7] text-[10px] font-semibold tracking-[.08em] text-[#817d79] uppercase">
            <tr>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Description</th>
              <th className="px-5 py-3">Party</th>
              <th className="px-5 py-3 text-right">Amount</th>
              <th className="px-5 py-3">Date</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((transaction) => (
              <tr
                key={`${transaction.type}-${transaction.id}`}
                className="border-t border-black/6 text-xs hover:bg-[#fdf9f7]"
              >
                <td className="px-5 py-4">
                  <Badge
                    label={TYPE_LABEL[transaction.type]}
                    tone={TYPE_TONE[transaction.type]}
                  />
                </td>
                <td className="max-w-64 px-5 py-4 text-[#76726e]">
                  <span className="line-clamp-1">{transaction.description}</span>
                </td>
                <td className="px-5 py-4 text-[#76726e]">{transaction.party}</td>
                <td className="px-5 py-4 text-right font-semibold">
                  {formatCurrency(transaction.amount)}
                </td>
                <td className="px-5 py-4 text-[#8a8682]">
                  {formatDate(transaction.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!transactions.length && !error && (
          <EmptyState label="No transactions yet." />
        )}
      </TableShell>
    </>
  );
}
