"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { DashboardError, DashboardSkeleton } from "@/components/ui/dashboard-kit";
import { ProjectDashboard } from "@/components/ui/project-dashboard";
import { buildDashboard, type DashboardData } from "@/lib/dashboard-data";

export function ClientOverview() {
  const { user } = useUser();
  const { getToken } = useAuth();

  const get = async <T,>(path: string): Promise<T> => {
    const token = await getToken();
    const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}${path}?role=client`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Your dashboard could not be loaded.");
    return result.data as T;
  };

  const { data, error, refetch } = useQuery({
    queryKey: ["client-dashboard", user?.id],
    enabled: Boolean(user),
    queryFn: () => get<DashboardData>("/dashboard/client"),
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
      subtitle="Your projects, your spending and everything held safely in escrow."
      actions={[
        { label: "Find a pro", href: "/talent", icon: Search, primary: true },
      ]}
      {...buildDashboard("client", data)}
    />
  );
}
