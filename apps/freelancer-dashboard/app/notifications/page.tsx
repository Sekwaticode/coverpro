import type { Metadata } from "next";
import { NotificationsDashboard } from "./notifications-dashboard";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Notifications | CoverPro",
  description:
    "Review updates about bookings, contracts, payments, and messages.",
};

export default function NotificationsPage() {
  return (
    <Suspense>
      <NotificationsDashboard />
    </Suspense>
  );
}
