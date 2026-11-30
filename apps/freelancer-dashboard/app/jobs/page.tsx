import type { Metadata } from "next";
import { Suspense } from "react";
import { FreelancerDashboard } from "../freelancer-dashboard";

export const metadata: Metadata = {
  title: "Find Jobs | CoverPro",
  description: "Discover projects that match your profile.",
};

export default function FindJobsPage() {
  return (
    <Suspense>
      <FreelancerDashboard />
    </Suspense>
  );
}
