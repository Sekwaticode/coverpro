import type { ComponentType } from "react";

/** Any icon that takes lucide-style props. */
export type IconComponent = ComponentType<{
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  "aria-hidden"?: boolean | "true" | "false";
}>;
