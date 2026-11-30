import type { Metadata } from "next";
import { Suspense } from "react";
import { HelpCenter } from "@/components/ui/help-center";
import { AgencyShell } from "../_components/dashboard/agency-shell";

export const metadata: Metadata = { title: "Help center | CoverPro" };

export default function Page() {
  return (
    <Suspense>
      <AgencyShell>
        <HelpCenter role="agency" />
      </AgencyShell>
    </Suspense>
  );
}
