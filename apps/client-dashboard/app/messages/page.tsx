import type { Metadata } from "next";
import { ClientShell } from "../_components/dashboard/client-shell";
import { MessagesDashboard } from "../_components/messages/messages-dashboard";

export const metadata: Metadata = { title: "Messages", description: "Communicate with pros and companies connected to your bookings and contracts." };

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ conversationId?: string }>;
}) {
  const { conversationId } = await searchParams;

  return (
    <ClientShell>
      <MessagesDashboard conversationId={conversationId} />
    </ClientShell>
  );
}
