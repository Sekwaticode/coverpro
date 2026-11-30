import type { Metadata } from "next";
import { fetchAdmin } from "../../_components/fetch-admin";
import { ProfitOverview, type ProfitData } from "../../_components/profit-overview";
import { ErrorBanner } from "../../_components/ui";

export const metadata: Metadata = { title: "Profits" };

export default async function ProfitsPage() {
  const { data, error } = await fetchAdmin<ProfitData>("/admin/profits");
  return data ? <ProfitOverview data={data} /> : <ErrorBanner message={error ?? "Request failed."} />;
}
