import type { Metadata } from "next";
import { formatDate } from "../../_components/format";
import { ModerationAction } from "../../_components/moderation-action";
import { QueuePage } from "../../_components/queue-page";
import { Badge } from "../../_components/ui";

export const metadata: Metadata = { title: "Support" };

type Row = {
  id: string;
  status: "OPEN" | "RESOLVED";
  email: string;
  role: string;
  subject: string;
  message: string;
  reply: string | null;
  createdAt: string;
};

export default function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  return (
    <QueuePage<Row>
      searchParams={searchParams}
      source="support"
      eyebrow="Help"
      title="Support"
      description="Messages from the help centre. Replies go out by email."
      empty="No messages."
      columns={[
        {
          heading: "Status",
          cell: (row) => <Badge label={row.status} tone={row.status === "OPEN" ? "red" : "green"} />,
        },
        {
          heading: "From",
          cell: (row) => `${row.email} · ${row.role === "CLIENT" ? "client" : "pro"}`,
        },
        {
          heading: "Message",
          wide: true,
          cell: (row) => (
            <>
              <strong className="block">{row.subject}</strong>
              {row.message}
              {row.reply && <em className="mt-2 block">Reply: {row.reply}</em>}
            </>
          ),
        },
        { heading: "Sent", cell: (row) => formatDate(row.createdAt) },
        {
          heading: "Action",
          cell: (row) =>
            row.status === "OPEN" ? (
              <ModerationAction
                path={`support/${row.id}/reply`}
                label="Reply"
                title={`Reply to ${row.email}`}
                description="Your reply is emailed and the request is closed."
                noteLabel="Reply"
              />
            ) : null,
        },
      ]}
    />
  );
}
