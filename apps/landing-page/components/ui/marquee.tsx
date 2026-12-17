import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface MarqueeProps extends Omit<ComponentPropsWithoutRef<"div">, "children"> {
  /** Whether to reverse the animation direction. */
  reverse?: boolean;
  /** Whether to pause while the pointer or keyboard focus is inside. */
  pauseOnHover?: boolean;
  /**
   * Content to scroll. Pass a function to render the repeated copies
   * differently, e.g. to keep their links out of the tab order.
   */
  children: ReactNode | ((isCopy: boolean) => ReactNode);
  /** Whether to animate vertically instead of horizontally. */
  vertical?: boolean;
  /** Number of times to render the content. */
  repeat?: number;
  /** Time one full pass takes: slow 120s, normal 40s, fast 10s. */
  speed?: "slow" | "normal" | "fast";
}

const speedVariants = {
  slow: "[--duration:120s]",
  normal: "[--duration:40s]",
  fast: "[--duration:10s]",
};

export function Marquee({
  className,
  reverse = false,
  pauseOnHover = false,
  children,
  vertical = false,
  repeat = 5,
  speed = "normal",
  ...props
}: MarqueeProps) {
  return (
    <div
      {...props}
      className={cn(
        "group flex overflow-hidden p-1 [--gap:6px] [gap:var(--gap)]",
        // Without the animation, scrolling is the only way to reach every item.
        "motion-reduce:overflow-auto",
        speedVariants[speed],
        vertical ? "flex-col" : "flex-row",
        className,
      )}
    >
      {Array.from({ length: repeat }, (_, i) => (
        <div
          key={i}
          aria-hidden={i > 0 || undefined}
          className={cn(
            "flex shrink-0 justify-around [gap:var(--gap)] motion-reduce:animate-none",
            vertical ? "animate-marquee-vertical flex-col" : "animate-marquee flex-row",
            pauseOnHover &&
              "group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused]",
            reverse && "[animation-direction:reverse]",
            i > 0 && "motion-reduce:hidden",
          )}
        >
          {typeof children === "function" ? children(i > 0) : children}
        </div>
      ))}
    </div>
  );
}
