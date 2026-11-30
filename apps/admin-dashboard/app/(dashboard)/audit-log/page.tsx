import type { Metadata } from "next";
import { PageHeader } from "../../_components/admin-shell";
import { EmptyState, ErrorBanner, Pagination, TableShell } from "../../_components/ui";
import { fetchAdmin } from "../../_components/fetch-admin";
import { formatDate } from "../../_components/format";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

interface AuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  target: string | null;
  ip: string | null;
  createdAt: string;
}

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const { data, error } = await fetchAdmin<{ results: AuditEntry[]; hasMore: boolean }>(
    `/admin/audit-log?limit=${PAGE_SIZE}&offset=${offset}`,
  );
  const entries = data?.results ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Audit log"
        description="Admin sign-ins, changes, and views of personal data, newest first."
      />
      {error && <ErrorBanner message={error} />}
      <TableShell
        title="Activity"
        description="Entries can't be edited or removed from here"
        count={entries.length}
        footer={
          <Pagination
            offset={offset}
            limit={PAGE_SIZE}
            count={entries.length}
            hasMore={data?.hasMore ?? false}
            basePath="/audit-log"
          />
        }
      >
        <table className="w-full min-w-180 border-collapse text-left">
          <thead className="bg-[#fdf9f7] text-[10px] font-semibold tracking-[.08em] text-[#817d79] uppercase">
            <tr>
              <th className="px-5 py-3">When</th>
              <th className="px-5 py-3">Admin</th>
              <th className="px-5 py-3">Action</th>
              <th className="px-5 py-3">Target</th>
              <th className="px-5 py-3">IP</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className="border-t border-black/6 text-xs hover:bg-[#fdf9f7]">
                <td className="px-5 py-4 text-[#8a8682]">{formatDate(entry.createdAt)}</td>
                <td className="px-5 py-4 font-semibold">{entry.adminEmail}</td>
                <td className="px-5 py-4">{entry.action}</td>
                <td className="max-w-80 px-5 py-4 break-words text-[#76726e]">
                  {entry.target ?? "—"}
                </td>
                <td className="px-5 py-4 text-[#8a8682]">{entry.ip ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!entries.length && !error && <EmptyState label="Nothing recorded yet." />}
      </TableShell>
    </>
  );
}
