export const agencyHeaderNavigation = [
  { href: "/", label: "Dashboard" },
  { href: "/services", label: "Services" },
  { href: "/bookings", label: "Bookings" },
  { href: "/contracts", label: "Contracts" },
  { href: "/team", label: "Team" },
] as const;

export const agencyNavigation = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/board", label: "Board", icon: "check-circle" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/people", label: "Team & clients", icon: "team" },
  { href: "/services", label: "Services", icon: "shop" },
  { href: "/bookings", label: "Bookings", icon: "calendar" },
  { href: "/payout-details", label: "Payouts", icon: "money" },
  { href: "/contracts", label: "Contracts", icon: "contract" },
  { href: "/team", label: "Manage team", icon: "team" },
  { href: "/messages", label: "Messages", icon: "message" },
  { href: "/finances", label: "Earnings", icon: "wallet" },
  { href: "/help", label: "Help", icon: "question-circle" },
  { href: "/settings?section=overview", label: "Settings", icon: "settings" },
] as const;
