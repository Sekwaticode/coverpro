"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Store } from "lucide-react";
import { DashboardError, DashboardSkeleton } from "@/components/ui/dashboard-kit";
import { ProjectDashboard } from "@/components/ui/project-dashboard";
import { buildDashboard, type DashboardData } from "@/lib/dashboard-data";

export function AgencyOverview() {
  const { user } = useUser();
  const { getToken } = useAuth();

  const { data, error, refetch } = useQuery({
    queryKey: ["agency-dashboard", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/dashboard/pro?role=freelancer&scope=agency`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Your dashboard could not be loaded.");
      return result.data as DashboardData;
    },
  });
  // Same query as the sidebar, so this is served from its cache.
  const { data: agency } = useQuery({
    queryKey: ["agency-mine"],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/agency/mine?role=freelancer`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "The company could not be loaded.");
      return result.data as { name: string } | null;
    },
  });

  if (!data) {
    return error ? (
      <DashboardError message={error.message} onRetry={() => void refetch()} />
    ) : (
      <DashboardSkeleton />
    );
  }

  return (
    <ProjectDashboard
      title={agency?.name ?? "Company dashboard"}
      subtitle="Your company's projects, earnings and everything held in escrow."
      actions={[
        { label: "Company services", href: "/services", icon: Store, primary: true },
        { label: "Bookings", href: "/bookings", icon: CalendarCheck },
      ]}
      {...buildDashboard("agency", data)}
    />
  );
}
