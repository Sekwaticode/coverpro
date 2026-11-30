import type { Metadata } from "next";
import { PageHeader } from "../../_components/admin-shell";
import { ErrorBanner, Pagination } from "../../_components/ui";
import { fetchAdmin } from "../../_components/fetch-admin";
import { DisputesTable, type AdminDispute } from "./disputes-table";

export const metadata: Metadata = { title: "Disputes" };

const PAGE_SIZE = 20;

export default async function DisputesPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const { data, error } = await fetchAdmin<{
    results: AdminDispute[];
    hasMore: boolean;
  }>(`/admin/disputes?limit=${PAGE_SIZE}&offset=${offset}`);
  const disputes = data?.results ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Needs attention"
        title="Disputes & refunds"
        description="Contracts where CoverPro has to step in. Open ones first."
      />
      {error && <ErrorBanner message={error} />}
      <DisputesTable
        disputes={disputes}
        footer={
          <Pagination
            offset={offset}
            limit={PAGE_SIZE}
            count={disputes.length}
            hasMore={data?.hasMore ?? false}
            basePath="/disputes"
          />
        }
      />
    </>
  );
}
