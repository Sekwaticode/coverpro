// Plain module (not "use client") so server components can import the data.
export type NavigationSection = {
  title: string;
  href: string;
  isActive?: boolean;
};

export const siteNavigation: NavigationSection[] = [
  { title: "Browse services", href: "/talents" },
  { title: "How it works", href: "/#how-it-works" },
  { title: "Pricing", href: "/#pricing" },
  { title: "For pros", href: "/signup?role=freelancer" },
  { title: "Companies", href: "/agencies" },
];
