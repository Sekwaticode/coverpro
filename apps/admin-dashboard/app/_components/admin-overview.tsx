"use client";

import { ReceiptText, Users } from "lucide-react";
import { ProfitStrip, type ProfitData } from "./profit-overview";
import { ProjectDashboard } from "@/components/ui/project-dashboard";
import { buildDashboard, type DashboardData } from "@/lib/dashboard-data";

export interface AdminDashboardData extends DashboardData {
  platform: {
    pros: number;
    clients: number;
    agencies: number;
    activeServices: number;
    jobPosts: number;
    proposals: number;
    connectsRevenue: number;
    disputes: number;
  };
}

export function AdminOverview({
  data,
  profits,
}: {
  data: AdminDashboardData;
  profits: ProfitData | null;
}) {
  const { platform } = data;
  const count = (value: number) => value.toLocaleString("en-US");
  const facts = [
    { label: "Pros", value: count(platform.pros) },
    { label: "Clients", value: count(platform.clients) },
    { label: "Companies", value: count(platform.agencies) },
    { label: "Active services", value: count(platform.activeServices) },
    { label: "Open disputes", value: count(platform.disputes), alert: platform.disputes > 0 },
    { label: "Job posts", value: count(platform.jobPosts) },
    { label: "Proposals", value: count(platform.proposals) },
    { label: "Connects revenue", value: `R${count(platform.connectsRevenue)}` },
  ];

  return (
    <ProjectDashboard
      title="Marketplace overview"
      subtitle="Escrow, revenue and projects across every side of CoverPro."
      lead={profits ? <ProfitStrip data={profits} /> : null}
      actions={[
        { label: "Transactions", href: "/transactions", icon: ReceiptText, primary: true },
        { label: "Accounts", href: "/accounts", icon: Users },
      ]}
      {...buildDashboard("admin", data)}
    >
      <section className="mt-4 rounded-[20px] bg-white p-5" aria-label="Marketplace">
        <h2 className="text-[17px] font-medium tracking-[-0.02em]">Marketplace</h2>
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-xs text-[#76726e]">{fact.label}</dt>
              <dd
                className={`mt-1 text-xl font-semibold tracking-[-0.03em] ${fact.alert ? "text-[#a83232]" : ""}`}
              >
                {fact.value}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </ProjectDashboard>
  );
}
