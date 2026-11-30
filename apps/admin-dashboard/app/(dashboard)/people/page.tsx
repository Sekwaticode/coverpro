import type { Metadata } from "next";
import { PeopleView } from "@/components/ui/people-view";

export const metadata: Metadata = { title: "People" };

export default function Page() {
  return <PeopleView role="admin" />;
}
