import { Check } from "lucide-react";

import { PillLink } from "@/components/ui/pill-link";
import { cn } from "@/lib/utils";

import { SectionHeading } from "./section-heading";

const plans = [
  {
    name: "For clients",
    price: "R0",
    unit: "to join and book",
    text: "Pay the price on the listing into escrow. CoverPro adds no booking fee.",
    points: [
      "Pay nothing until the pro accepts",
      "Approve each milestone before it is released",
      "Request changes or open a dispute if it isn't right",
    ],
    note: "If you ask to cancel after paying, the escrow refund fee comes off your refund. You see it first.",
    cta: { label: "Hire a pro", href: "/signup?role=client" },
    dark: false,
  },
  {
    name: "For pros and agencies",
    price: "10%",
    unit: "when you get paid",
    text: "Free to join and free to list. The fee and TradeSafe's processing fee come off your payouts.",
    points: [
      "No monthly cost and no bidding for work",
      "See that the money is in escrow before you start",
      "No reply in 7 days? The milestone is approved automatically",
    ],
    note: "If you cancel a paid booking, you cover the escrow refund fee from your next bookings.",
    cta: { label: "Join as a pro", href: "/signup?role=freelancer" },
    dark: true,
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          align="center"
          eyebrow="Pricing"
          title="Free to start. Pay when work gets done."
          description="No subscriptions, for clients or for pros."
        />

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {plans.map(({ name, price, unit, text, points, note, cta, dark }) => (
            <article
              key={name}
              className={cn(
                "flex flex-col rounded-3xl border border-border p-7 sm:p-9",
                dark ? "bg-foreground text-background" : "bg-card",
              )}
            >
              <h3 className="font-sans text-base font-bold tracking-tight">{name}</h3>
              <p className="mt-5 flex flex-wrap items-baseline gap-x-3">
                <span className="font-display text-6xl font-semibold tracking-[-0.04em]">{price}</span>
                <span className={dark ? "text-background/70" : "text-muted-foreground"}>{unit}</span>
              </p>
              <p className={cn("mt-5 leading-7", dark ? "text-background/70" : "text-muted-foreground")}>
                {text}
              </p>
              <ul className="mt-6 mb-7 space-y-3">
                {points.map((point) => (
                  <li key={point} className="flex gap-3 text-[15px] leading-6">
                    <Check
                      aria-hidden="true"
                      className="mt-1 size-4 shrink-0 text-primary"
                      strokeWidth={3}
                    />
                    {point}
                  </li>
                ))}
              </ul>
              <p
                className={cn(
                  "mt-auto border-t pt-5 text-sm leading-6",
                  dark
                    ? "border-background/15 text-background/70"
                    : "border-border text-muted-foreground",
                )}
              >
                {note}
              </p>
              <PillLink href={cta.href} tone={dark ? "primary" : "dark"} className="mt-6 self-start">
                {cta.label}
              </PillLink>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
