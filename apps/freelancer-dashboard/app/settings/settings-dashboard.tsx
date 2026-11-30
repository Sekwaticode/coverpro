"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardHeader } from "../_components/dashboard/dashboard-header";
import { WorkspaceSidebar } from "../_components/dashboard/workspace-sidebar";
import { EarningsStatementModal } from "../_components/settings/earnings-statement-modal";
import { FinanceModal } from "../_components/settings/finance-modal";
import { FinanceOverview } from "../_components/settings/finance-overview";
import { type SettingsSectionId } from "../_components/settings/settings-data";
import { SettingsNavigation } from "../_components/settings/settings-navigation";
import {
  AccountPanel,
  AgencyPanel,
  ConnectsPanel,
  EarningsPanel,
  IdentityVerificationPanel,
  WithdrawalPanel,
} from "../_components/settings/settings-panels";
import { useQueryClient } from "@tanstack/react-query";

const validSections: SettingsSectionId[] = [
  "overview",
  "connects",
  "earnings",
  "withdrawal",
  "agency",
  "verification",
  "security",
  "notifications",
];

export function SettingsDashboard({
  initialSection,
  paymentStatus,
}: {
  initialSection?: string;
  paymentStatus?: string;
}) {
  const [section, setSection] = useState<SettingsSectionId>(
    validSections.includes(initialSection as SettingsSectionId)
      ? (initialSection as SettingsSectionId)
      : "overview",
  );
  const [modal, setModal] = useState<"connects" | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (paymentStatus !== "success") return;

    void Promise.all([
      queryClient.invalidateQueries({ queryKey: ["connects"] }),
      queryClient.invalidateQueries({ queryKey: ["connects-history"] }),
    ]);
  }, [paymentStatus, queryClient]);

  const openSection = (nextSection: SettingsSectionId) => {
    setSection(nextSection);
    router.push(`/settings?section=${nextSection}`, { scroll: false });
  };

  return (
    <div className="min-h-svh bg-[#faf3ee] font-(family-name:--font-dm-sans) text-[#272624]">
      <DashboardHeader />
      <main className="mx-auto max-w-360 px-5 py-8 sm:px-8 lg:py-10">
        <div className="grid items-start gap-6 xl:grid-cols-[240px_minmax(0,1fr)]">
          <WorkspaceSidebar />
          <div className="min-w-0">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-[#e66d31] uppercase">
                Account center
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
                Settings
              </h1>
              <p className="mt-2 text-sm text-[#77736f]">
                Manage your finances, account preferences, security, and
                marketplace activity.
              </p>
            </div>

            <div className="mt-8 grid items-start gap-5 lg:grid-cols-[235px_minmax(0,1fr)]">
              <div className="lg:sticky lg:top-24">
                <SettingsNavigation active={section} onChange={openSection} />
              </div>
              <div className="min-w-0">
                {section === "overview" && (
                  <FinanceOverview
                    onOpenSection={openSection}
                    onBuyConnects={() => setModal("connects")}
                    onWithdraw={() => openSection("withdrawal")}
                    onDownloadStatement={() => setStatementOpen(true)}
                  />
                )}
                {section === "connects" && (
                  <ConnectsPanel onBuy={() => setModal("connects")} />
                )}
                {section === "earnings" && (
                  <EarningsPanel
                    onWithdraw={() => openSection("withdrawal")}
                    onDownloadStatement={() => setStatementOpen(true)}
                  />
                )}
                {section === "withdrawal" && <WithdrawalPanel />}
                {section === "agency" && <AgencyPanel />}
                {section === "verification" && (
                  <IdentityVerificationPanel />
                )}
                {["security", "notifications"].includes(section) && (
                  <AccountPanel kind={section as "security" | "notifications"} />
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      {modal && <FinanceModal onClose={() => setModal(null)} />}
      {statementOpen && (
        <EarningsStatementModal onClose={() => setStatementOpen(false)} />
      )}
    </div>
  );
}

