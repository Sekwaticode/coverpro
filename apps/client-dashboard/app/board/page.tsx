import type { Metadata } from "next";
import { Suspense } from "react";
import { KanbanBoard } from "@/components/ui/kanban-board";
import { ClientShell } from "../_components/dashboard/client-shell";

export const metadata: Metadata = { title: "Board" };

export default function Page() {
  return (
    <Suspense>
      <ClientShell>
        <KanbanBoard role="client" />
      </ClientShell>
    </Suspense>
  );
}
