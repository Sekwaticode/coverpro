import type { Metadata } from "next";
import { Header } from "../_components/landing-page/header";
import { AgenciesDirectory } from "./agencies-directory";

export const metadata: Metadata = {
  title: "Find a company | CoverPro",
  description: "Browse companies and teams across South Africa. Fixed prices, with your money held in escrow until you approve the work.",
  alternates: { canonical: "/agencies" },
};

export default function AgenciesPage() {
  return (
    <div className="min-h-svh bg-[#f6f3ee] font-sans text-[#1b1522]">
      <Header />
      <AgenciesDirectory />
    </div>
  );
}
