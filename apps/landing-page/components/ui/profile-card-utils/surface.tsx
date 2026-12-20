import type { ComponentProps } from "react";
import { cn } from "./cn";

const variants = {
  card: "rounded-3xl border border-line bg-surface text-ink",
} as const;

const paddings = { none: "", md: "p-4" } as const;

export function Surface({
  variant = "card",
  padding = "none",
  className,
  ...props
}: ComponentProps<"div"> & {
  variant?: keyof typeof variants;
  padding?: keyof typeof paddings;
}) {
  return (
    <div className={cn("flex flex-col", variants[variant], paddings[padding], className)} {...props} />
  );
}
