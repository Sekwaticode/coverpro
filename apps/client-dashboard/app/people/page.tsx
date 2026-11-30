import type { Metadata } from "next";
import { Suspense } from "react";
import { PeopleView } from "@/components/ui/people-view";
import { ClientShell } from "../_components/dashboard/client-shell";

export const metadata: Metadata = { title: "People" };

export default function Page() {
  return (
    <Suspense>
      <ClientShell>
        <PeopleView role="client" />
      </ClientShell>
    </Suspense>
  );
}
