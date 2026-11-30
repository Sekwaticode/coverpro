import type { Metadata } from "next";
import { KanbanBoard } from "@/components/ui/kanban-board";

export const metadata: Metadata = { title: "Board" };

export default function Page() {
  return <KanbanBoard role="admin" />;
}
