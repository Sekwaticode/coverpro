import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { SectionHeading } from "./section-heading";

type Row = { label: string; value: ReactNode; strong?: boolean };

const amount = (value: string) => <span className="font-mono">{value}</span>;

const status = (value: string, done = true) => (
  <span
    className={cn(
      "rounded-full px-2.5 py-1 font-mono text-[11px]",
      done ? "bg-[#daf1e4] text-[#1f6b45]" : "border border-border text-muted-foreground",
    )}
  >
    {value}
  </span>
);

const benefits: { title: string; text: string; rows: Row[] }[] = [
  {
    title: "The full price upfront",
    text: "Pros list services at a fixed price, split into milestones. You see the cost and the timeline before you book.",
    rows: [
      { label: "Wedding shoot", value: amount("R8,000") },
      { label: "Edited album", value: amount("R4,500") },
      { label: "Total", value: amount("R12,500"), strong: true },
    ],
  },
  {
    title: "Money held until you approve",
    text: "You pay TradeSafe, our escrow partner. Each milestone is released to the pro once you approve it.",
    rows: [
      { label: "Paid into escrow", value: status("Held") },
      { label: "Milestone 1", value: status("Released") },
      { label: "Milestone 2", value: status("In review", false) },
    ],
  },
  {
    title: "Pros you can check",
    text: "Pros verify their identity before they list. Look through their past work and client reviews before you choose.",
    rows: [
      { label: "Identity", value: status("Verified") },
      { label: "Past work", value: status("On profile") },
      { label: "Reviews", value: status("From clients") },
    ],
  },
];

export function BenefitsSection() {
  return (
    <section id="benefits" className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          eyebrow="What you get"
          title="Everything between booked and paid"
          description="The price, the payment and the person doing the work, all clear before you start."
        />

        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {benefits.map(({ title, text, rows }) => (
            <article key={title} className="rounded-3xl border border-border bg-card p-6 sm:p-7">
              <div aria-hidden="true" className="space-y-2.5 rounded-2xl bg-muted p-5">
                {rows.map(({ label, value, strong }) => (
                  <div
                    key={label}
                    className={cn(
                      "flex h-10 items-center justify-between rounded-[10px] border border-border px-3 text-[13px] font-semibold",
                      strong ? "bg-foreground text-background" : "bg-card",
                    )}
                  >
                    {label}
                    {value}
                  </div>
                ))}
              </div>
              <h3 className="mt-7 font-sans text-lg font-bold tracking-tight">{title}</h3>
              <p className="mt-3 leading-[1.65] text-muted-foreground">{text}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
