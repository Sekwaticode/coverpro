export const agencyHeaderNavigation = [
  { href: "/", label: "Dashboard" },
  { href: "/jobs", label: "Find jobs" },
  { href: "/services", label: "Services" },
  { href: "/bookings", label: "Bookings" },
  { href: "/proposals", label: "Proposals" },
  { href: "/contracts", label: "Contracts" },
  { href: "/team", label: "Team" },
] as const;

export const agencyNavigation = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/board", label: "Board", icon: "check-circle" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/people", label: "Team & clients", icon: "team" },
  { href: "/jobs", label: "Find jobs", icon: "search" },
  { href: "/services", label: "Services", icon: "shop" },
  { href: "/bookings", label: "Bookings", icon: "calendar" },
  { href: "/payout-details", label: "Payouts", icon: "money" },
  { href: "/proposals", label: "Proposals", icon: "proposal" },
  { href: "/contracts", label: "Contracts", icon: "contract" },
  { href: "/team", label: "Manage team", icon: "team" },
  { href: "/messages", label: "Messages", icon: "message" },
  { href: "/finances", label: "Finances", icon: "wallet" },
  { href: "/help", label: "Help", icon: "question-circle" },
  { href: "/settings?section=overview", label: "Settings", icon: "settings" },
] as const;
