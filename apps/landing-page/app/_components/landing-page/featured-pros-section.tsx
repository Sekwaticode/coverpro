import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ProfileCard } from "@/components/ui/profile-card";

import { rand, type PublicService } from "../public-services";
import { SectionHeading } from "./section-heading";

type FeaturedService = PublicService & {
  owner: {
    type: "Freelancer" | "Agency";
    profileId: string;
    name: string;
    avatarUrl: string | null;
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

function ServiceCard({
  service,
  owner,
}: {
  service: FeaturedService;
  owner: NonNullable<FeaturedService["owner"]>;
}) {
  return (
    <ProfileCard
      className="h-full"
      name={owner.name}
      avatarSrc={owner.avatarUrl ?? undefined}
      role={
        <>
          <span className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs">
            {service.category}
            {owner.verified && (
              <span className="inline-flex items-center gap-1">
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-primary" />
                Identity verified
              </span>
            )}
          </span>
          <span className="mt-3 block text-base font-semibold text-foreground">{service.title}</span>
        </>
      }
      bio={<span className="line-clamp-3">{service.description}</span>}
      stats={[
        { label: "Fixed price", value: rand(service.price) },
        {
          label: "Delivery",
          value: `${service.deliveryDays} ${service.deliveryDays === 1 ? "day" : "days"}`,
        },
      ]}
      primaryAction={
        <Button asChild className="rounded-full font-semibold">
          <Link
            href={`/${owner.type === "Agency" ? "agency" : "talent"}/${owner.profileId}#services`}
            aria-label={`View service: ${service.title}`}
          >
            View service
          </Link>
        </Button>
      }
    />
  );
}

export async function FeaturedProsSection() {
  const services = await getNewestServices();
  if (!services.length) return null;

  return (
    <section id="pros" className="py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
        <SectionHeading
          eyebrow="New on CoverPro"
          title="Services you can book now"
          description="Fixed prices and clear milestones, paid through escrow."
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
            <ServiceCard key={service.id} service={service} owner={service.owner!} />
          ))}
        </div>
      </div>
    </section>
  );
}
