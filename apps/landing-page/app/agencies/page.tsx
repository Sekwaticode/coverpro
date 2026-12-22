import { Header } from "../_components/landing-page/header";
import { AgenciesDirectory } from "./agencies-directory";

export default function AgenciesPage() {
  return (
    <div className="min-h-svh bg-[#f6f3ee] font-sans text-[#1b1522]">
      <Header />
      <AgenciesDirectory />
    </div>
  );
}
