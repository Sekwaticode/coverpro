"use client";

import { useAuth, useUser } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AgencyShell } from "../_components/dashboard/agency-shell";
import { Icon } from "../_components/ui/icon";

type EarningsOverview = {
  lifetime: number;
  totalFees: number;
  recentEarnings: Array<{
    id: string;
    title: string;
    client: string;
    grossAmount: number;
    feeAmount: number;
    amount: number;
    date: string;
  }>;
};

type EarningsSummary = {
  currentMonthTotal: number;
  series: Array<{ month: string; total: number }>;
};

const formatCurrency = (value: number) =>
  `R${value.toLocaleString("en-ZA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function EarningsDashboard() {
  const { user } = useUser();
  const { getToken } = useAuth();
  const [search, setSearch] = useState("");

  const get = async <T,>(path: string): Promise<T> => {
    const token = await getToken();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}${path}?role=freelancer`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Company earnings could not be loaded.");
    return result.data as T;
  };

  const { data: overview, error } = useQuery({
    queryKey: ["agency-earnings-overview"],
    enabled: Boolean(user),
    queryFn: () => get<EarningsOverview>("/agency/earnings/overview"),
  });
  const { data: summary } = useQuery({
    queryKey: ["agency-earnings-summary"],
    enabled: Boolean(user),
    queryFn: () => get<EarningsSummary>("/agency/earnings/summary"),
  });

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (overview?.recentEarnings ?? []).filter(
      (item) => !query || `${item.title} ${item.client}`.toLowerCase().includes(query),
    );
  }, [overview, search]);

  const tiles: [string, number | undefined][] = [
    ["This month", summary?.currentMonthTotal],
    ["Lifetime", overview?.lifetime],
    ["CoverPro & TradeSafe fees", overview?.totalFees],
  ];

  return (
    <AgencyShell>
      <p className="text-xs font-semibold tracking-[0.14em] text-[#e66d31] uppercase">
        Company earnings
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Earnings</h1>
      <p className="mt-2 max-w-2xl text-sm text-[#77736f]">
        From approved milestones, after fees. TradeSafe releases each payment within 1 day to the
        bank account in{" "}
        <Link href="/payout-details" className="font-semibold text-[#dd5c1b] hover:underline">
          Payouts
        </Link>
        .
      </p>

      {error && <p className="mt-5 text-sm text-[#a65050]">{error.message}</p>}

      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {tiles.map(([label, value]) => (
          <article key={label} className="rounded-2xl border border-black/8 bg-white p-5">
            <p className="text-xs text-[#807c78]">{label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-[-0.035em]">
              {value === undefined ? "..." : formatCurrency(value)}
            </p>
          </article>
        ))}
      </section>

      <section className="mt-5 overflow-hidden rounded-2xl border border-black/8 bg-white">
        <header className="flex flex-col justify-between gap-3 border-b border-black/7 p-5 sm:flex-row sm:items-center">
          <h2 className="text-lg font-semibold">Recent earnings</h2>
          <label className="flex h-10 items-center gap-2 rounded-xl border border-black/9 px-3 sm:w-72">
            <Icon name="search" size={17} />
            <span className="sr-only">Search earnings</span>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search earnings"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
        </header>
        {shown.map((item, index) => (
          <div
            key={item.id}
            className={`flex items-center gap-4 px-5 py-4 sm:px-6 ${index ? "border-t border-black/6" : ""}`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="mt-1 truncate text-xs text-[#8a8682]">
                {item.client} · {new Date(item.date).toLocaleDateString("en-ZA")}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold">{formatCurrency(item.amount)}</p>
              <p className="mt-1 text-[10px] text-[#8a8682]">
                {formatCurrency(item.grossAmount)} − {formatCurrency(item.feeAmount)} fees
              </p>
            </div>
          </div>
        ))}
        {overview && !shown.length && (
          <p className="px-5 py-10 text-center text-xs text-[#8f8b87]">No earnings yet.</p>
        )}
      </section>
    </AgencyShell>
  );
}
