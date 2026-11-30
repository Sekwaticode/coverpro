import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectCalendar } from "@/components/ui/project-calendar";
import { ClientShell } from "../_components/dashboard/client-shell";

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return (
    <Suspense>
      <ClientShell>
        <ProjectCalendar role="client" />
      </ClientShell>
    </Suspense>
  );
}
