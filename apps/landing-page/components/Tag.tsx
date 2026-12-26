import type { HTMLAttributes } from "react";

import { cn } from "@/lib/utils";

/** Colours a tag can take on pages that turn on `.colorful-tags` (see globals.css). */
export type TagTone =
  | "blue"
  | "pink"
  | "lime"
  | "black"
  | "sky"
  | "orange"
  | "white"
  | "mint"
  | "yellow";

type TagProps = HTMLAttributes<HTMLDivElement> & { tone?: TagTone };

/** Small pill label with a dot. Inside `.colorful-tags` it becomes a solid colour pill. */
export default function Tag({ className, children, tone, ...props }: TagProps) {
  return (
    <div
      data-tag
      data-tone={tone}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-foreground",
        className,
      )}
      {...props}
    >
      <span data-tag-dot aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#3fae74]" />
      <span>{children}</span>
    </div>
  );
}
