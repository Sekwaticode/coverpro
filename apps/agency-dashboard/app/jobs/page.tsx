import type { Metadata } from "next";
import { Suspense } from "react";
import { AgencyJobFeed } from "../_components/jobs/agency-job-feed";

export const metadata: Metadata = {
  title: "Find Jobs | CoverPro",
  description: "Discover projects that match your company.",
};

export default function FindJobsPage() {
  return (
    <Suspense>
      <AgencyJobFeed />
    </Suspense>
  );
}
