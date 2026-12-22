import Link from "next/link";

import { Marquee } from "@/components/ui/marquee";
import { serviceCategories, talentSearchHref } from "@/lib/service-categories";
import { cn } from "@/lib/utils";

const faces = [
  "font-display font-semibold",
  "font-sans font-medium",
  "font-mono",
  "font-display font-bold",
];

/** A slow line of every service category; each one opens its search. */
export function CategoryStrip() {
  return (
    <section aria-label="Service categories" className="border-y border-border">
      <Marquee pauseOnHover repeat={2} speed="slow" className="py-5 [--gap:72px]">
        {(isCopy) =>
          serviceCategories.map(({ label }, index) => (
            <Link
              key={label}
              href={talentSearchHref(label)}
              tabIndex={isCopy ? -1 : undefined}
              className={cn(
                "text-[22px] whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                faces[index % faces.length],
              )}
            >
              {label}
            </Link>
          ))
        }
      </Marquee>
    </section>
  );
}
