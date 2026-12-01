import type { Metadata } from "next";
import { Suspense } from "react";
import { EarningsDashboard } from "./earnings-dashboard";

export const metadata: Metadata = {
  title: "Company Earnings | CoverPro",
  description: "What the company has earned from approved milestones.",
};

export default function AgencyEarningsPage() {
  return (
    <Suspense>
      <EarningsDashboard />
    </Suspense>
  );
}
