import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectAnalytics } from "@/components/ui/project-analytics";
import { ClientShell } from "../_components/dashboard/client-shell";

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  return (
    <Suspense>
      <ClientShell>
        <ProjectAnalytics role="client" />
      </ClientShell>
    </Suspense>
  );
}
