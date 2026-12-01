import { UserPlus, Wallet } from "lucide-react";

import type { DropdownNavItem } from "@/components/ui/dropdown-navigation";
import { serviceGroups, talentSearchHref } from "@/lib/service-categories";

type SubMenus = NonNullable<DropdownNavItem["subMenus"]>;

/**
 * Dropdown contents, keyed by the top-level link in `siteNavigation`.
 * Kept apart from navigation.ts because icons can't be passed from
 * server to client components; only the client header imports this.
 */
export const navSubMenus: Record<string, SubMenus> = {
  "/talents": serviceGroups.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({ ...item, link: talentSearchHref(item.label) })),
  })),
  "/signup?role=freelancer": [
    {
      title: "Work on CoverPro",
      items: [
        {
          label: "Join as a pro",
          description: "List your services at your own price",
          icon: UserPlus,
          link: "/signup?role=freelancer",
        },
        {
          label: "Getting paid",
          description: "Paid into TradeSafe escrow before you start",
          icon: Wallet,
          link: "/#how-it-works",
        },
      ],
    },
  ],
};
