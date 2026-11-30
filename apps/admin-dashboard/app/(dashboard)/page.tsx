import type { Metadata } from "next";
import { AdminOverview, type AdminDashboardData } from "../_components/admin-overview";
import type { ProfitData } from "../_components/profit-overview";
import { AdminIcon } from "../_components/admin-icon";
import { ErrorBanner, Pagination } from "../_components/ui";
import { fetchAdmin } from "../_components/fetch-admin";
import { formatDate } from "../_components/format";

export const metadata: Metadata = { title: "Overview" };

const PAGE_SIZE = 10;

interface ActivityItem {
  type: string;
  id: string;
  title: string;
  createdAt: string;
}

export default async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ offset?: string }>;
}) {
  const offset = Math.max(0, Number((await searchParams).offset) || 0);
  const [{ data, error }, profits, activity] = await Promise.all([
    fetchAdmin<AdminDashboardData>("/admin/dashboard"),
    fetchAdmin<ProfitData>("/admin/profits"),
    fetchAdmin<{ results: ActivityItem[]; hasMore: boolean }>(
      `/admin/overview/activity?limit=${PAGE_SIZE}&offset=${offset}`,
    ),
  ]);
  const recentActivity = activity.data?.results ?? [];

  return (
    <>
      {(error || profits.error || activity.error) && (
        <ErrorBanner message={error ?? profits.error ?? activity.error ?? "Request failed."} />
      )}

      {data && <AdminOverview data={data} profits={profits.data} />}

      <section className="mt-4 overflow-hidden rounded-[20px] bg-white">
        <header className="border-b border-black/7 p-5">
          <h2 className="font-semibold">Recent activity</h2>
          <p className="mt-1 text-xs text-[#817d79]">
            Latest accounts, companies, job posts, and contracts — newest first
          </p>
        </header>
        <div>
          {recentActivity.map((item, index) => (
            <div
              key={`${item.type}-${item.id}`}
              className={`flex items-center gap-3 px-5 py-3.5 ${index ? "border-t border-black/6" : ""}`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f8efea] text-[#dd5c1b]">
                <AdminIcon name="trend" size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{item.title}</p>
                <p className="mt-0.5 text-[10px] text-[#8a8682]">{item.type}</p>
              </div>
              <span className="shrink-0 text-[10px] text-[#9b9894]">
                {formatDate(item.createdAt)}
              </span>
            </div>
          ))}
          {!recentActivity.length && (
            <div className="p-10 text-center text-sm text-[#817d79]">
              No activity yet.
            </div>
          )}
        </div>
        <Pagination
          offset={offset}
          limit={PAGE_SIZE}
          count={recentActivity.length}
          hasMore={activity.data?.hasMore ?? false}
          basePath="/"
        />
      </section>
    </>
  );
}
