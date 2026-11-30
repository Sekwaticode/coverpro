import type { Metadata } from "next";
import { Suspense } from "react";
import { HelpCenter } from "@/components/ui/help-center";
import { ClientShell } from "../_components/dashboard/client-shell";

export const metadata: Metadata = { title: "Help center" };

export default function Page() {
  return (
    <Suspense>
      <ClientShell>
        <HelpCenter role="client" />
      </ClientShell>
    </Suspense>
  );
}
