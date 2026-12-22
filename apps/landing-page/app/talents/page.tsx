import { Suspense } from "react";
import { TalentsDirectory } from "./talents-directory";
import { Header } from "../_components/landing-page/header";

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
