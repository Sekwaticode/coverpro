import { ShieldCheck } from "lucide-react";

import Tag from "@/components/Tag";
import { PillLink } from "@/components/ui/pill-link";

import { HeroBooking } from "./hero-booking";

export function HeroSection() {
  return (
    <section className="overflow-hidden">
      <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pt-14 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10 lg:px-10 lg:pt-16 lg:pb-24">
        <div>
          <Tag tone="blue">Freelancers and service pros in South Africa</Tag>

          <h1 className="mt-7 text-[2.75rem] leading-[1.06] font-semibold tracking-[-0.04em] text-foreground sm:text-6xl xl:text-7xl">
            Hire trusted pros. Pay when it&apos;s{" "}
            <span className="inline-block rounded-2xl bg-[var(--highlight,var(--primary))] px-3 pb-1.5 whitespace-nowrap text-primary-foreground">
              done right.
            </span>
          </h1>

          <p className="mt-6 max-w-[31rem] text-lg leading-[1.65] text-muted-foreground">
            Book web developers, photographers, builders, makeup artists and more at a fixed
            price. TradeSafe holds your money in escrow until you approve the work.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <PillLink href="/signup">Get started</PillLink>
            <PillLink href="/talents" tone="outline">
              Browse services
            </PillLink>
          </div>

          <p className="mt-6 flex items-center gap-2.5 text-sm text-muted-foreground">
            <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-[#2f8f5d]" />
            Pros verify their identity before they can list a service
          </p>
        </div>

        <HeroBooking />
      </div>
    </section>
  );
}
