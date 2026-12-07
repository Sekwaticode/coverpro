import { Icon } from "@iconify/react";

/** Shown next to a pro's name once VerifyNow has confirmed their ID. */
export function IdVerifiedBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="ID verified by CoverPro with VerifyNow"
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[#faece4] px-2 py-0.5 text-[11px] font-semibold tracking-normal text-[#c75319] ${className}`}
    >
      <Icon icon="solar:verified-check-bold" width="14" />
      ID verified
    </span>
  );
}
