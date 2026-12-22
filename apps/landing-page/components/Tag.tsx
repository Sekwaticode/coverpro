import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/** Small pill label with a dot. */
export default function Tag({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-foreground",
        className,
      )}
      {...props}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#3fae74]" />
      <span>{children}</span>
    </div>
  );
}
