export const headerNavigation = [
  { href: "/", label: "Dashboard" },
  { href: "/jobs", label: "Find jobs" },
  { href: "/services", label: "My services" },
  { href: "/bookings", label: "Bookings" },
  { href: "/my-proposals", label: "My proposals" },
  { href: "/contracts", label: "Contracts" },
] as const;

export const sidebarNavigation = [
  { href: "/", label: "Dashboard", icon: "solar:home-2-linear" },
  { href: "/board", label: "Board", icon: "solar:checklist-minimalistic-linear" },
  { href: "/calendar", label: "Calendar", icon: "solar:calendar-mark-linear" },
  { href: "/analytics", label: "Analytics", icon: "solar:chart-2-linear" },
  { href: "/people", label: "My clients", icon: "solar:users-group-two-rounded-linear" },
  { href: "/jobs", label: "Find jobs", icon: "solar:magnifer-linear" },
  { href: "/services", label: "My services", icon: "solar:shop-2-linear" },
  { href: "/bookings", label: "Bookings", icon: "solar:calendar-linear" },
  { href: "/payout-details", label: "Payouts", icon: "solar:wallet-money-linear" },
  {
    href: "/my-proposals",
    label: "My proposals",
    icon: "solar:document-text-linear",
  },
  {
    href: "/contracts",
    label: "Contracts",
    icon: "solar:case-round-linear",
  },
  {
    href: "/saved-jobs",
    label: "Saved jobs",
    icon: "solar:bookmark-linear",
  },
  {
    href: "/messages",
    label: "Messages",
    icon: "solar:chat-round-dots-linear",
  },
  {
    href: "/help",
    label: "Help",
    icon: "solar:question-circle-linear",
  },
  {
    href: "/settings?section=overview",
    label: "Settings",
    icon: "solar:settings-linear",
  },
] as const;
