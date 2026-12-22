import { PillLink } from "@/components/ui/pill-link";

export function GetStartedSection() {
  return (
    <section id="get-started" className="pb-24 sm:pb-28">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="relative isolate overflow-hidden rounded-3xl border border-border bg-card px-6 py-16 text-center sm:px-12 sm:py-24">
          <div aria-hidden className="dot-grid absolute inset-0 -z-10" />
          <div
            aria-hidden
            className="absolute -right-24 -bottom-40 -z-10 size-96 rounded-full bg-primary/25 blur-[90px]"
          />
          <h2 className="mx-auto max-w-2xl text-4xl leading-[1.08] font-semibold text-balance sm:text-5xl">
            Get the job done right, and paid for fairly.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-7 text-muted-foreground">
            Clients get verified pros and protected payments. Pros are paid from escrow for every
            approved milestone.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <PillLink href="/signup?role=client">Hire a pro</PillLink>
            <PillLink href="/signup?role=freelancer" tone="outline">
              Join as a pro
            </PillLink>
          </div>
        </div>
      </div>
    </section>
  );
}
