import { Features } from "@/components/ui/features-9";
import HeroOne from "@/components/ui/hero-01";
import GridBackground from "@/components/ui/hero-01-utils/grid-background";
import Integrations from "@/sections/Integrations";
import { AgenciesSection } from "./_components/landing-page/agencies-section";
import { FeaturedProsSection } from "./_components/landing-page/featured-pros-section";
import { Footer } from "./_components/landing-page/footer";
import { GetStartedSection } from "./_components/landing-page/get-started-section";
import { HowItWorksSection } from "./_components/landing-page/how-it-works-section";
import { LandingPageShell } from "./_components/landing-page/landing-page-shell";

export default function HomePage() {
  return (
    <LandingPageShell>
      <GridBackground />
      <div id="top">
        <HeroOne>
          <Features />
          <div className="integrations-section">
            <Integrations />
          </div>
          <FeaturedProsSection />
          <HowItWorksSection />
          <AgenciesSection />
          <GetStartedSection />
        </HeroOne>
      </div>
      <Footer className="bg-transparent" />
    </LandingPageShell>
  );
}
