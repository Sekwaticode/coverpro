import { CircleCheck, LockKeyhole, MessageCircle, Search, ShieldCheck } from "lucide-react";

import { SectionHeading } from "./section-heading";

const steps = [
  {
    icon: Search,
    title: "Choose a service",
    body: "Browse verified pros and their fixed-price services, each with its milestones and timeline. Check their work and reviews first.",
  },
  {
    icon: MessageCircle,
    title: "Request it and chat",
    body: "Say what you need and when. If the pro accepts, a chat opens so you can agree on the details before you pay anything.",
  },
  {
    icon: LockKeyhole,
    title: "Pay into escrow",
    body: "You pay the full price to TradeSafe, our escrow partner. The pro can see it's secured, but it isn't released yet.",
  },
  {
    icon: CircleCheck,
    title: "Approve the work, release payment",
    body: "Each milestone is paid when you approve it. Not happy? Request changes. If you don't respond within 7 days, it's approved automatically.",
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-16 bg-background py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          icon={ShieldCheck}
          eyebrow="How escrow works"
          title={
            <>
              Every rand protected,{" "}
              <span className="text-primary">from deposit to delivery.</span>
            </>
          }
          description="No more paying upfront and hoping the work shows up. TradeSafe holds the payment for each stage until you sign it off."
        />

        <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(({ icon: Icon, title, body }, index) => (
            <li
              key={title}
              className="relative rounded-2xl border border-border bg-background p-6 shadow-xl shadow-black/5"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="text-sm font-semibold text-muted-foreground/60">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-6 text-lg font-semibold tracking-tight text-foreground">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
