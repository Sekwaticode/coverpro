import type { Metadata } from "next";
import { Features } from "@/components/ui/features-9";
import { AgenciesSection } from "./_components/landing-page/agencies-section";
import { BenefitsSection } from "./_components/landing-page/benefits-section";
import { CategoryStrip } from "./_components/landing-page/category-strip";
import { DotBackground } from "./_components/landing-page/dot-background";
import { FeaturedProsSection } from "./_components/landing-page/featured-pros-section";
import { Footer } from "./_components/landing-page/footer";
import { GetStartedSection } from "./_components/landing-page/get-started-section";
import { Header } from "./_components/landing-page/header";
import { HeroSection } from "./_components/landing-page/hero-section";
import { HowItWorksSection } from "./_components/landing-page/how-it-works-section";
import { PricingSection } from "./_components/landing-page/pricing-section";

export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function HomePage() {
  return (
    <div id="top" className="isolate [--background:#ffffff] [--muted:#f6f3ee]">
      <DotBackground />
      <Header />
      <main>
        <HeroSection />
        <CategoryStrip />
        <BenefitsSection />
        <Features />
        <FeaturedProsSection />
        <HowItWorksSection />
        <AgenciesSection />
        <PricingSection />
        <GetStartedSection />
      </main>
      <Footer className="bg-transparent" />
    </div>
  );
}
