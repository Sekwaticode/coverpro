import { Suspense } from "react";
import { ClientOverview } from "./_components/dashboard/client-overview";
import { ClientShell } from "./_components/dashboard/client-shell";

export default function ClientDashboardPage() {
  return (
    <Suspense>
      <ClientShell>
        <ClientOverview />
      </ClientShell>
    </Suspense>
  );
}
