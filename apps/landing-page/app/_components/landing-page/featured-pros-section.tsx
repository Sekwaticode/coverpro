import { ArrowRight, Clock, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { rand, type PublicService } from "../public-services";
import { SectionHeading } from "./section-heading";

type FeaturedService = PublicService & {
  owner: {
    type: "Freelancer" | "Agency";
    profileId: string;
    name: string;
    verified: boolean;
  } | null;
};

const SHOWN = 3;

/** The newest real services. Nothing is shown until there are some. */
async function getNewestServices(): Promise<FeaturedService[]> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/listings/public`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return [];
    const { data } = await response.json();
    const listings: FeaturedService[] = Array.isArray(data?.listings) ? data.listings : [];
    return listings.filter((listing) => listing.owner).slice(0, SHOWN);
  } catch {
    return [];
  }
}

export async function FeaturedProsSection() {
  const services = await getNewestServices();
  if (!services.length) return null;

  return (
    <section id="pros" className="border-y border-border bg-secondary py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          icon={Sparkles}
          eyebrow="New on CoverPro"
          title="Services you can book now."
          description="Fixed prices, clear milestones, paid through escrow."
          action={
            <Button asChild variant="outline" className="self-start rounded-full font-semibold sm:self-auto">
              <Link href="/talents">
                Browse all
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          }
        />

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {services.map((service) => (
            <Link
              key={service.id}
              href={`/${service.owner!.type === "Agency" ? "agency" : "talent"}/${service.owner!.profileId}#services`}
              className="flex flex-col rounded-3xl border border-border bg-background p-6 shadow-xl shadow-black/5 transition hover:-translate-y-1 hover:shadow-2xl hover:shadow-black/10"
            >
              <span className="self-start rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">
                {service.category}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-foreground">{service.title}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">
                {service.description}
              </p>
              <p className="mt-4 flex items-center gap-1.5 text-sm text-foreground">
                {service.owner!.name}
                {service.owner!.verified && (
                  <ShieldCheck aria-label="Identity verified" className="h-4 w-4 text-primary" />
                )}
              </p>
              <div className="mt-auto flex items-center justify-between border-t border-border pt-4 text-sm">
                <strong>{rand(service.price)}</strong>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  {service.deliveryDays} {service.deliveryDays === 1 ? "day" : "days"}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
