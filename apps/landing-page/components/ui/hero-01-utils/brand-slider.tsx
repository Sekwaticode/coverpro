import { type MarqueeCardItem, MarqueeCards } from "@/components/ui/marquee-card";

export default function BrandSlider({ items }: { items: MarqueeCardItem[] }) {
  return (
    <section className="mx-auto max-w-6xl px-5 pb-20 sm:px-8">
      <div className="flex items-center gap-4">
        <span className="h-px flex-1 bg-linear-to-r from-transparent to-foreground/15" />
        <p className="text-center text-sm text-muted-foreground">
          Everything you need to get the job done
        </p>
        <span className="h-px flex-1 bg-linear-to-l from-transparent to-foreground/15" />
      </div>

      <MarqueeCards items={items} ariaLabel="CoverPro platform features" className="mt-8" />
    </section>
  );
}
