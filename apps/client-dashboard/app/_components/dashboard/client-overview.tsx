"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { DashboardError, DashboardSkeleton } from "@/components/ui/dashboard-kit";
import { ProjectDashboard } from "@/components/ui/project-dashboard";
import { buildDashboard, type DashboardData } from "@/lib/dashboard-data";

interface JobPostsOverview {
  activeJobPosts: {
    id: string;
    title: string;
    budget: number;
    level: string;
    duration: string;
    proposalCount: number;
  }[];
}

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
  const { data: jobs } = useQuery({
    queryKey: ["client-dashboard-overview"],
    enabled: Boolean(user),
    queryFn: () => get<JobPostsOverview>("/client/dashboard-overview"),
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
        { label: "Post a job", href: "/jobs/new", icon: Plus },
      ]}
      {...buildDashboard("client", data)}
    >
      {jobs?.activeJobPosts.length ? (
        <section className="mt-4 overflow-hidden rounded-[20px] bg-white">
          <header className="flex items-center justify-between border-b border-black/7 p-5">
            <h2 className="text-[17px] font-medium tracking-[-0.02em]">Active job posts</h2>
            <Link href="/jobs" className="text-xs font-semibold text-[#b84a12] hover:underline">
              View all
            </Link>
          </header>
          {jobs.activeJobPosts.map((job, index) => (
            <div
              key={job.id}
              className={`flex flex-wrap items-center justify-between gap-3 p-5 ${index ? "border-t border-black/6" : ""}`}
            >
              <div>
                <h3 className="text-sm font-semibold">{job.title}</h3>
                <p className="mt-1 text-xs text-[#76726e]">
                  Fixed price · R{job.budget.toLocaleString("en-US")} · {job.level} · {job.duration}
                </p>
              </div>
              <Link
                href={`/proposals?job=${job.id}`}
                className="rounded-full border border-black/10 px-3 py-2 text-xs font-semibold"
              >
                {job.proposalCount} proposals
              </Link>
            </div>
          ))}
        </section>
      ) : null}
    </ProjectDashboard>
  );
}
