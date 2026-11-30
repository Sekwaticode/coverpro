import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectAnalytics } from "@/components/ui/project-analytics";
import { AgencyShell } from "../_components/dashboard/agency-shell";

export const metadata: Metadata = { title: "Analytics | CoverPro" };

export default function Page() {
  return (
    <Suspense>
      <AgencyShell>
        <ProjectAnalytics role="agency" />
      </AgencyShell>
    </Suspense>
  );
}
