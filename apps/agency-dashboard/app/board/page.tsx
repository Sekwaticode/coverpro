import type { Metadata } from "next";
import { Suspense } from "react";
import { KanbanBoard } from "@/components/ui/kanban-board";
import { AgencyShell } from "../_components/dashboard/agency-shell";

export const metadata: Metadata = { title: "Board | CoverPro" };

export default function Page() {
  return (
    <Suspense>
      <AgencyShell>
        <KanbanBoard role="agency" />
      </AgencyShell>
    </Suspense>
  );
}
