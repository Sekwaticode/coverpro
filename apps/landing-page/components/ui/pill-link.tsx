import Link from "next/link";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const tones = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  dark: "bg-foreground text-background hover:bg-foreground/85",
  outline: "border border-border bg-card text-foreground hover:bg-muted",
};

/** A link that looks like a button: the site's main call-to-action style. */
export function PillLink({
  tone = "primary",
  size = "lg",
  className,
  ...props
}: ComponentProps<typeof Link> & { tone?: keyof typeof tones; size?: "default" | "lg" }) {
  return (
    <Link
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
        size === "lg" ? "h-12 px-6 text-base" : "h-10 px-4.5 text-[15px]",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
