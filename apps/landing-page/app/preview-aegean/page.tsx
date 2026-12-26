import type { CSSProperties } from "react";
import type { Metadata } from "next";

import { Features } from "@/components/ui/features-9";
import { AgenciesSection } from "../_components/landing-page/agencies-section";
import { BenefitsSection } from "../_components/landing-page/benefits-section";
import { CategoryStrip } from "../_components/landing-page/category-strip";
import { FeaturedProsSection } from "../_components/landing-page/featured-pros-section";
import { Footer } from "../_components/landing-page/footer";
import { GetStartedSection } from "../_components/landing-page/get-started-section";
import { Header } from "../_components/landing-page/header";
import { HeroSection } from "../_components/landing-page/hero-section";
import { HowItWorksSection } from "../_components/landing-page/how-it-works-section";
import { PricingSection } from "../_components/landing-page/pricing-section";

export const metadata: Metadata = {
  title: "Palette preview: Sun Glare",
  robots: { index: false, follow: false },
};

/**
 * Trial of the Pantone set: Sun Glare, Exuberant Orange, Blue Violet,
 * Cloud Dancer and Darkest Hour.
 * Same sections as the home page; only the theme variables change.
 */
const palette = {
  // Palette
  "--sun-glare": "#DCEB00",
  "--exuberant-orange": "#FF5A2C",
  "--blue-violet": "#685BC7",
  "--cloud-dancer": "#F0EEE9",
  "--darkest-hour": "#232323",

  // Theme: Cloud Dancer page, Darkest Hour text, Blue Violet actions
  "--page-bg": "#F0EEE9",
  "--page-dot": "#d9d5cc",
  "--background": "#f6f5f1",
  "--foreground": "#232323",
  "--primary": "#685BC7",
  "--primary-foreground": "#ffffff",
  "--secondary": "#e4e1d9",
  "--secondary-foreground": "#232323",
  "--muted": "#e7e4dd",
  "--muted-foreground": "#5c5a56",
  // Sun Glare for badges and soft highlights, with dark text on top
  "--accent": "#ecf590",
  "--accent-foreground": "#232323",
  "--card": "#fbfaf7",
  "--card-foreground": "#232323",
  "--popover": "#fbfaf7",
  "--popover-foreground": "#232323",
  "--border": "rgb(35 35 35 / 0.12)",
  "--input": "rgb(35 35 35 / 0.16)",
  "--ring": "#685BC7",

  // Exuberant Orange for the few loud moments
  "--highlight": "#FF5A2C",
  "--seal-from": "#ff7a52",
  "--seal-to": "#FF5A2C",
  "--seal-edge": "#c23d15",
  "--seal-glow": "rgb(194 61 21 / 0.45)",
  "--seal-inset": "rgb(140 40 10 / 0.45)",

  // Escrow chart
  "--chart-funded": "#685BC7",
  "--chart-released": "#DCEB00",
} as CSSProperties;

export default function PalettePreviewPage() {
  return (
    <div id="top" className="colorful-tags relative isolate" style={palette}>
      {/* Faint grid on white with a soft fuchsia glow at the top. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 h-full w-full bg-white bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px]"
      >
        <div className="absolute top-0 right-0 left-0 -z-10 m-auto h-[310px] w-[310px] rounded-full bg-fuchsia-400 opacity-20 blur-[100px]" />
      </div>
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
