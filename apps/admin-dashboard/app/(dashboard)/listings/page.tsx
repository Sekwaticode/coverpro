import type { Metadata } from "next";
import { formatCurrency, formatDate } from "../../_components/format";
import { ModerationAction } from "../../_components/moderation-action";
import { QueuePage } from "../../_components/queue-page";
import { Badge } from "../../_components/ui";

export const metadata: Metadata = { title: "Services" };

type Row = {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  status: "ACTIVE" | "PAUSED" | "REMOVED";
  removedReason: string | null;
  agencyName: string | null;
  ownerEmail: string | null;
  createdAt: string;
};

const TONE = { ACTIVE: "green", PAUSED: "gray", REMOVED: "red" } as const;

export default function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  return (
    <QueuePage<Row>
      searchParams={searchParams}
      source="listings"
      eyebrow="Marketplace"
      title="Services"
      description="Every service pros and companies have published, newest first."
      empty="No services yet."
      columns={[
        { heading: "Status", cell: (row) => <Badge label={row.status} tone={TONE[row.status]} /> },
        {
          heading: "Service",
          wide: true,
          cell: (row) => (
            <>
              <strong className="block">{row.title}</strong>
              <span className="line-clamp-2 text-[#76726e]">{row.description}</span>
              {row.removedReason && <em className="block">Removed: {row.removedReason}</em>}
            </>
          ),
        },
        { heading: "Category", cell: (row) => row.category },
        { heading: "Price", cell: (row) => formatCurrency(row.price) },
        {
          heading: "Owner",
          cell: (row) => [row.agencyName, row.ownerEmail].filter(Boolean).join(" · ") || "—",
        },
        { heading: "Created", cell: (row) => formatDate(row.createdAt) },
        {
          heading: "Action",
          cell: (row) =>
            row.status === "REMOVED" ? (
              <ModerationAction
                path={`listings/${row.id}/restore`}
                label="Restore"
                title="Restore this service?"
                description="It comes back paused; its owner decides when it goes live."
              />
            ) : (
              <ModerationAction
                path={`listings/${row.id}/remove`}
                label="Remove"
                title="Remove this service?"
                description="Clients can no longer see or book it. Existing bookings aren't affected."
                noteLabel="Reason (sent to the owner)"
                danger
              />
            ),
        },
      ]}
    />
  );
}
