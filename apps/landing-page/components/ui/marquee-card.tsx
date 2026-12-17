import { type LucideIcon, Star } from "lucide-react";
import Link from "next/link";

import { CardContent, GlassFilter, LiquidCard } from "@/components/ui/liquid-glass-card";
import { Marquee } from "@/components/ui/marquee";

export type MarqueeCardItem = {
  title: string;
  subtitle: string;
  content: string;
  /** Shown in the round badge when there is no avatar. */
  icon?: LucideIcon;
  avatar?: string;
  /** Stars out of 5. Only for real client reviews. */
  rating?: number;
  href?: string;
};

export function MarqueeCards({
  items,
  ariaLabel,
  className,
}: {
  items: MarqueeCardItem[];
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div role="region" aria-label={ariaLabel} className={className}>
      <GlassFilter />
      <Marquee pauseOnHover speed="slow" repeat={2} className="py-3">
        {(isCopy) =>
          items.map(({ icon: Icon, ...item }) => (
            <LiquidCard key={item.title} className="relative mx-1 w-80 rounded-3xl">
              <CardContent>
                <div className="mb-4 flex items-center gap-3">
                  {item.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.avatar} alt="" className="size-10 rounded-full object-cover" />
                  ) : (
                    Icon && (
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                        <Icon aria-hidden className="size-5" />
                      </span>
                    )
                  )}
                  <div>
                    <p className="font-semibold">
                      {item.href ? (
                        // The link's ::after covers the card, so all of it is clickable.
                        <Link
                          href={item.href}
                          tabIndex={isCopy ? -1 : undefined}
                          className="outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                        >
                          {item.title}
                        </Link>
                      ) : (
                        item.title
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">{item.subtitle}</p>
                  </div>
                </div>
                <p>{item.content}</p>
                {item.rating ? (
                  <div role="img" aria-label={`${item.rating} out of 5 stars`} className="mt-3 flex gap-1">
                    {Array.from({ length: item.rating }, (_, i) => (
                      <Star key={i} className="size-4 fill-[#fff200] text-[#fff200]" />
                    ))}
                  </div>
                ) : null}
              </CardContent>
            </LiquidCard>
          ))
        }
      </Marquee>
    </div>
  );
}
