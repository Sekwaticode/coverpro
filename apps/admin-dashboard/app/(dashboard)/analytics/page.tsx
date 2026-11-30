import type { Metadata } from "next";
import { ProjectAnalytics } from "@/components/ui/project-analytics";

export const metadata: Metadata = { title: "Analytics" };

export default function Page() {
  return <ProjectAnalytics role="admin" />;
}
