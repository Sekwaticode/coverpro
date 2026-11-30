import type { Metadata } from "next";
import { PageHeader } from "../../_components/admin-shell";
import {
  Badge,
  EmptyState,
  ErrorBanner,
  Pagination,
  TableShell,
} from "../../_components/ui";
import { ModerationAction } from "../../_components/moderation-action";
import { fetchAdmin } from "../../_components/fetch-admin";
import { formatDate, initialsFor } from "../../_components/format";

export const metadata: Metadata = { title: "Accounts" };

const PAGE_SIZE = 20;

interface AdminAccount {
  id: string;
  type: "Freelancer" | "Client" | "Agency";
  name: string;
  avatarUrl: string | null;
  email: string;
  verified: boolean;
  paymentVerified: boolean;
  onboarded: boolean;
  suspended: boolean;
  suspendedReason: string | null;
  deleted: boolean;
  createdAt: string;
}

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const { data, error } = await fetchAdmin<{
    results: AdminAccount[];
    hasMore: boolean;
  }>(`/admin/accounts?limit=${PAGE_SIZE}&offset=${offset}`);
  const accounts = data?.results ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Directory"
        title="Accounts"
        description="Every pro, client, and company account, newest first."
      />
      {error && <ErrorBanner message={error} />}
      <TableShell
        title="Account explorer"
        description="Clients, pros, and companies in one place"
        count={accounts.length}
        footer={
          <Pagination
            offset={offset}
            limit={PAGE_SIZE}
            count={accounts.length}
            hasMore={data?.hasMore ?? false}
            basePath="/accounts"
          />
        }
      >
        <table className="w-full min-w-180 border-collapse text-left">
          <thead className="bg-[#fdf9f7] text-[10px] font-semibold tracking-[.08em] text-[#817d79] uppercase">
            <tr>
              <th className="px-5 py-3">Account</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3">Joined</th>
              <th className="px-5 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr
                key={account.id}
                className="border-t border-black/6 text-xs hover:bg-[#fdf9f7]"
              >
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    {account.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={account.avatarUrl}
                        alt=""
                        className="h-9 w-9 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e35e1c] text-[9px] font-semibold text-white">
                        {initialsFor(account.name)}
                      </span>
                    )}
                    <strong>{account.name}</strong>
                  </div>
                </td>
                <td className="px-5 py-4 text-[#76726e]">{account.type}</td>
                <td className="px-5 py-4 text-[#76726e]">{account.email}</td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap gap-1.5">
                    {account.deleted && <Badge label="Deleted" tone="gray" />}
                    {account.suspended && <Badge label="Suspended" tone="red" />}
                    {account.verified && <Badge label="Verified" tone="green" />}
                    {account.onboarded ? (
                      <Badge label="Onboarded" tone="blue" />
                    ) : (
                      <Badge label="Incomplete" tone="amber" />
                    )}
                  </div>
                </td>
                <td className="px-5 py-4 text-[#8a8682]">
                  {formatDate(account.createdAt)}
                </td>
                <td className="px-5 py-4">
                  {account.deleted || account.type === "Agency" ? null : account.suspended ? (
                    <ModerationAction
                      path={`accounts/${account.id}/reinstate`}
                      label="Reinstate"
                      title={`Reinstate ${account.name}?`}
                      description={`Suspended because: ${account.suspendedReason ?? "no reason recorded"}`}
                    />
                  ) : (
                    <ModerationAction
                      path={`accounts/${account.id}/suspend`}
                      label="Suspend"
                      title={`Suspend ${account.name}?`}
                      description="They're signed out, hidden and can't use CoverPro, and so is any company they own. Escrow isn't touched."
                      noteLabel="Reason (sent to them)"
                      danger
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!accounts.length && !error && <EmptyState label="No accounts yet." />}
      </TableShell>
    </>
  );
}
