import type { Metadata } from "next";
import { Suspense } from "react";
import { PeopleView } from "@/components/ui/people-view";
import { AgencyShell } from "../_components/dashboard/agency-shell";

export const metadata: Metadata = { title: "People | CoverPro" };

export default function Page() {
  return (
    <Suspense>
      <AgencyShell>
        <PeopleView role="agency" />
      </AgencyShell>
    </Suspense>
  );
}
