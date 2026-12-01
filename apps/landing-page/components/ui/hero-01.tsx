import {
  BadgeCheck,
  Bell,
  FileText,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MessageCircle,
  ShieldCheck,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import HeroSection from "@/components/ui/hero-01-utils/hero";
import type { NavigationSection } from "@/components/ui/hero-01-utils/header";
import Header from "@/components/ui/hero-01-utils/header";
import { siteNavigation } from "@/components/ui/hero-01-utils/navigation";
import BrandSlider, {
  BrandList,
} from "@/components/ui/hero-01-utils/brand-slider";

import GridBackground from "@/components/ui/hero-01-utils/grid-background";

export default function AgencyHeroSection({
  children,
}: {
  /** Page sections rendered inside <main> after the hero. */
  children?: ReactNode;
}) {
  const navigationData: NavigationSection[] = siteNavigation.map((item) => ({
    ...item,
    isActive: item.href === "/",
  }));

  const brandList: BrandList[] = [
    { name: "Escrow payments", icon: ShieldCheck, href: "/#how-it-works" },
    { name: "Milestone tracking", icon: ListChecks, href: "/#how-it-works" },
    { name: "Built-in messaging", icon: MessageCircle, href: "/#features" },
    { name: "Verified pro profiles", icon: BadgeCheck, href: "/talents" },
    { name: "Client & pro dashboards", icon: LayoutDashboard, href: "/#features" },
    { name: "Fixed prices", icon: FileText, href: "/#how-it-works" },
    { name: "Reviews & ratings", icon: Star, href: "/talents" },
    { name: "Agency teams", icon: Users, href: "/agencies" },
    { name: "Real-time notifications", icon: Bell, href: "/#features" },
    { name: "Secure payouts", icon: Wallet, href: "/#how-it-works" },
    { name: "Dispute support", icon: LifeBuoy, href: "/#features" },
  ];

  return (
    <div className="relative">
      <Header navigationData={navigationData} />
      <main>
        {/* Pulled up under the 80px floating header so the background runs behind it. */}
        <div className="relative isolate -mt-20 overflow-hidden pt-20">
          <GridBackground />
          <HeroSection />
          <BrandSlider brandList={brandList} />
        </div>
        {children}
      </main>
    </div>
  );
}
