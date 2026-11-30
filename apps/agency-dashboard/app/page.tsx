import { Suspense } from "react";
import { AgencyOverview } from "./_components/dashboard/agency-overview";
import { AgencyShell } from "./_components/dashboard/agency-shell";

export default function AgencyDashboardPage() {
  return (
    <Suspense>
      <AgencyShell>
        <AgencyOverview />
      </AgencyShell>
    </Suspense>
  );
}
