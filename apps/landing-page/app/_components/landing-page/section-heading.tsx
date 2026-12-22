import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  action,
}: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  action?: ReactNode;
}) {
  const centered = align === "center";

  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        centered ? "items-center text-center" : "sm:flex-row sm:items-end sm:justify-between",
      )}
    >
      <div className={cn("max-w-[44rem]", centered && "mx-auto")}>
        <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
          {eyebrow}
        </p>
        <h2 className="mt-5 text-4xl leading-[1.08] font-semibold text-balance text-foreground sm:text-5xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-5 text-lg leading-7 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
