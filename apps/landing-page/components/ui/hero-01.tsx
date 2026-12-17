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
import BrandSlider from "@/components/ui/hero-01-utils/brand-slider";
import type { MarqueeCardItem } from "@/components/ui/marquee-card";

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

  const features: MarqueeCardItem[] = [
    {
      title: "Escrow payments",
      subtitle: "Payments",
      content: "Your payment is held in escrow by TradeSafe, not handed over upfront.",
      icon: ShieldCheck,
      href: "/#how-it-works",
    },
    {
      title: "Milestone tracking",
      subtitle: "Projects",
      content: "See what's funded, what's approved and what's been paid out.",
      icon: ListChecks,
      href: "/#how-it-works",
    },
    {
      title: "Built-in messaging",
      subtitle: "Communication",
      content: "Agree on the details and keep every gig on track in one chat.",
      icon: MessageCircle,
      href: "/#features",
    },
    {
      title: "Verified pro profiles",
      subtitle: "Trust",
      content: "Browse services from verified pros and agencies, and compare their work.",
      icon: BadgeCheck,
      href: "/talents",
    },
    {
      title: "Client & pro dashboards",
      subtitle: "Workspace",
      content: "Manage your bookings, messages and payments from one place.",
      icon: LayoutDashboard,
      href: "/#features",
    },
    {
      title: "Fixed prices",
      subtitle: "Pricing",
      content: "See the full price, milestones and timeline before you book.",
      icon: FileText,
      href: "/#how-it-works",
    },
    {
      title: "Reviews & ratings",
      subtitle: "Feedback",
      content: "Read client reviews and view past work before you choose a pro.",
      icon: Star,
      href: "/talents",
    },
    {
      title: "Agency teams",
      subtitle: "For agencies",
      content: "Bring your whole team onto one account with a public profile.",
      icon: Users,
      href: "/agencies",
    },
    {
      title: "Real-time notifications",
      subtitle: "Updates",
      content: "Know when there's a new message or an update on your booking.",
      icon: Bell,
      href: "/#features",
    },
    {
      title: "Secure payouts",
      subtitle: "For pros",
      content: "The money is secured before you start, then paid as milestones are approved.",
      icon: Wallet,
      href: "/#how-it-works",
    },
    {
      title: "Dispute support",
      subtitle: "Support",
      content: "Request changes if it isn't right, or open a dispute if you can't agree.",
      icon: LifeBuoy,
      href: "/#features",
    },
  ];

  return (
    <div className="relative">
      <Header navigationData={navigationData} />
      <main>
        <HeroSection />
        <BrandSlider items={features} />
        {children}
      </main>
    </div>
  );
}
