"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Store } from "lucide-react";
import { DashboardError, DashboardSkeleton } from "@/components/ui/dashboard-kit";
import { ProjectDashboard } from "@/components/ui/project-dashboard";
import { buildDashboard, type DashboardData } from "@/lib/dashboard-data";

export function ProOverview() {
  const { user } = useUser();
  const { getToken } = useAuth();

  const { data, error, refetch } = useQuery({
    queryKey: ["pro-dashboard", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/dashboard/pro?role=freelancer`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Your dashboard could not be loaded.");
      return result.data as DashboardData;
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
      title={user?.firstName ? `Welcome back, ${user.firstName}` : "Welcome back"}
      subtitle="Your projects, your earnings and everything held in escrow for you."
      actions={[
        { label: "My services", href: "/services", icon: Store, primary: true },
        { label: "Bookings", href: "/bookings", icon: CalendarCheck },
      ]}
      {...buildDashboard("pro", data)}
    />
  );
}
