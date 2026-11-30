import type { Metadata } from "next";
import { ProjectCalendar } from "@/components/ui/project-calendar";

export const metadata: Metadata = { title: "Calendar" };

export default function Page() {
  return <ProjectCalendar role="admin" />;
}
