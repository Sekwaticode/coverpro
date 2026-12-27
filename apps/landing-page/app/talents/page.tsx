import type { Metadata } from "next";
import { Suspense } from "react";
import { TalentsDirectory } from "./talents-directory";
import { Header } from "../_components/landing-page/header";

export const metadata: Metadata = {
  title: "Find a pro | CoverPro",
  description: "Browse freelancers and service pros across South Africa. Fixed prices, with your money held in escrow until you approve the work.",
  alternates: { canonical: "/talents" },
};

export default function TalentsPage() {
  return (
    <div className="min-h-svh bg-[#f6f3ee] font-sans text-[#1b1522]">
     <Header />

      <Suspense>
        <TalentsDirectory />
      </Suspense>
    </div>
  );
}
