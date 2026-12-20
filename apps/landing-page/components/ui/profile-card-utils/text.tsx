import type { ElementType, ReactNode } from "react";
import { cn } from "./cn";

const sizes = {
  caption: "text-xs font-medium",
  label: "text-sm font-medium",
  body: "text-sm font-semibold",
  stat: "text-base font-semibold",
  heading: "text-lg font-semibold",
} as const;

const tones = { default: "text-ink", soft: "text-ink-soft", faint: "text-ink-soft" } as const;
const weights = { medium: "font-medium", semibold: "font-semibold" } as const;
const leadings = { tight: "leading-tight", normal: "leading-6" } as const;

export function Text({
  as: Component = "p",
  size = "body",
  tone = "default",
  weight,
  leading = "tight",
  truncate,
  tabular,
  className,
  children,
}: {
  as?: ElementType;
  size?: keyof typeof sizes;
  tone?: keyof typeof tones;
  weight?: keyof typeof weights;
  leading?: keyof typeof leadings;
  truncate?: boolean;
  /** Equal-width digits, for figures. */
  tabular?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <Component
      className={cn(
        sizes[size],
        tones[tone],
        weight && weights[weight],
        leadings[leading],
        truncate && "truncate",
        tabular && "tabular-nums",
        className,
      )}
    >
      {children}
    </Component>
  );
}
