import type { Metadata } from "next";
import { formatDate } from "../../_components/format";
import { ModerationAction } from "../../_components/moderation-action";
import { QueuePage } from "../../_components/queue-page";
import { Badge } from "../../_components/ui";

export const metadata: Metadata = { title: "Reports" };

type Row = {
  id: string;
  status: "OPEN" | "RESOLVED";
  targetType: string;
  targetId: string;
  targetAccountId: string | null;
  targetLabel: string;
  targetEmail: string | null;
  targetSuspended: boolean;
  reporterEmail: string;
  reason: string;
  details: string;
  resolution: string | null;
  createdAt: string;
};

export default function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  return (
    <QueuePage<Row>
      searchParams={searchParams}
      source="reports"
      eyebrow="Trust"
      title="Reports"
      description="Services, profiles and clients people have flagged. Open ones first."
      empty="No reports."
      columns={[
        {
          heading: "Status",
          cell: (row) => <Badge label={row.status} tone={row.status === "OPEN" ? "red" : "green"} />,
        },
        {
          heading: "About",
          wide: true,
          cell: (row) => (
            <>
              <strong className="block">{row.targetLabel}</strong>
              {row.targetType.toLowerCase()} · {row.targetEmail ?? "account gone"}
              {row.targetSuspended && " · suspended"}
            </>
          ),
        },
        {
          heading: "Report",
          wide: true,
          cell: (row) => (
            <>
              <strong className="block">{row.reason.replace("_", " ").toLowerCase()}</strong>
              {row.details}
              {row.resolution && <em className="mt-1 block">Outcome: {row.resolution}</em>}
            </>
          ),
        },
        { heading: "From", cell: (row) => row.reporterEmail },
        { heading: "Sent", cell: (row) => formatDate(row.createdAt) },
        {
          heading: "Action",
          cell: (row) => (
            <div className="flex flex-col gap-2">
              {row.targetType === "LISTING" && row.status === "OPEN" && (
                <ModerationAction
                  path={`listings/${row.targetId}/remove`}
                  label="Remove service"
                  title="Remove this service?"
                  description="Clients can no longer see or book it."
                  noteLabel="Reason (sent to the owner)"
                  danger
                />
              )}
              {row.targetAccountId && !row.targetSuspended && row.status === "OPEN" && (
                <ModerationAction
                  path={`accounts/${row.targetAccountId}/suspend`}
                  label="Suspend account"
                  title="Suspend this account?"
                  description="They're signed out, hidden and can't use CoverPro. Escrow isn't touched."
                  noteLabel="Reason (sent to them)"
                  danger
                />
              )}
              {row.status === "OPEN" && (
                <ModerationAction
                  path={`reports/${row.id}/resolve`}
                  label="Resolve"
                  title="Resolve this report?"
                  description="Nobody is notified."
                  noteLabel="Outcome"
                />
              )}
            </div>
          ),
        },
      ]}
    />
  );
}
