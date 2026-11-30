import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectCalendar } from "@/components/ui/project-calendar";
import { AgencyShell } from "../_components/dashboard/agency-shell";

export const metadata: Metadata = { title: "Calendar | CoverPro" };

export default function Page() {
  return (
    <Suspense>
      <AgencyShell>
        <ProjectCalendar role="agency" />
      </AgencyShell>
    </Suspense>
  );
}
