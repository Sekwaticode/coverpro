import type { Metadata } from "next";
import { formatDate } from "../../_components/format";
import { ModerationAction } from "../../_components/moderation-action";
import { QueuePage } from "../../_components/queue-page";

export const metadata: Metadata = { title: "Identity checks" };

type Row = {
  id: string;
  accountId: string;
  email: string;
  documentType: string;
  reviewReason: string | null;
  createdAt: string;
};

export default function VerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  return (
    <QueuePage<Row>
      searchParams={searchParams}
      source="verifications"
      eyebrow="Trust"
      title="Identity checks"
      description="Checks that need a person. Look them up in VerifyNow by reference; CoverPro keeps no documents."
      empty="Nothing waiting for review."
      columns={[
        { heading: "Pro", cell: (row) => <strong>{row.email}</strong> },
        { heading: "Document", cell: (row) => row.documentType.replace("_", " ") },
        { heading: "Why", wide: true, cell: (row) => row.reviewReason ?? "—" },
        { heading: "VerifyNow reference", cell: (row) => <code>{row.id}</code> },
        { heading: "Started", cell: (row) => formatDate(row.createdAt) },
        {
          heading: "Decision",
          cell: (row) => (
            <div className="flex gap-2">
              <ModerationAction
                path={`verifications/${row.id}/approve`}
                label="Approve"
                title="Approve this pro?"
                description="They'll be shown as verified and can take paid work."
                noteLabel="What you checked (kept in the audit log)"
              />
              <ModerationAction
                path={`verifications/${row.id}/reject`}
                label="Reject"
                title="Reject this check?"
                description="They can try again with another document."
                noteLabel="Reason (sent to the pro)"
                danger
              />
            </div>
          ),
        },
      ]}
    />
  );
}
