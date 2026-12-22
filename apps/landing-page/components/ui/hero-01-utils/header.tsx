"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { LogOut, Menu } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownNavigation,
  type DropdownNavItem,
} from "@/components/ui/dropdown-navigation";
import { PillLink } from "@/components/ui/pill-link";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import { navSubMenus } from "./nav-menus";
import type { NavigationSection } from "./navigation";

export type { NavigationSection };

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="CoverPro home">
      <Image
        src="/coverpro-logo.png"
        alt=""
        width={40}
        height={40}
        priority
        className="h-10 w-10 rounded-full"
      />
      <span className="font-display text-[22px] font-bold tracking-[-0.03em] text-foreground">
        Cover<span className="text-primary">Pro</span>
      </span>
    </Link>
  );
}

function useAccount() {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const role = user?.unsafeMetadata?.role;
  const dashboardUrl =
    role === "client"
      ? process.env.NEXT_PUBLIC_CLIENT_DASHBOARD
      : role === "freelancer"
        ? process.env.NEXT_PUBLIC_FREELANCER_DASHBOARD
        : undefined;

  const logOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut({ redirectUrl: "/" });
    } finally {
      setIsSigningOut(false);
    }
  };

  return {
    isSignedIn: isLoaded && Boolean(user),
    dashboardUrl: dashboardUrl ?? "/login",
    isSigningOut,
    logOut,
  };
}

function AccountActions({ stacked = false }: { stacked?: boolean }) {
  const { isSignedIn, dashboardUrl, isSigningOut, logOut } = useAccount();

  return (
    <div className={cn("flex gap-1", stacked ? "flex-col-reverse gap-2" : "items-center")}>
      {isSignedIn ? (
        <>
          <Button
            variant="ghost"
            className="rounded-full font-semibold"
            onClick={logOut}
            disabled={isSigningOut}
          >
            <LogOut className="mr-1.5 h-4 w-4" />
            {isSigningOut ? "Logging out..." : "Log out"}
          </Button>
          <PillLink href={dashboardUrl} tone="dark" size="default">
            Go to dashboard
          </PillLink>
        </>
      ) : (
        <>
          <Button asChild variant="ghost" className="rounded-full font-semibold">
            <Link href="/login">Log in</Link>
          </Button>
          <PillLink href="/signup" tone="dark" size="default">
            Get started
          </PillLink>
        </>
      )}
    </div>
  );
}

export default function Header({
  navigationData,
}: {
  navigationData: NavigationSection[];
}) {
  const [open, setOpen] = useState(false);
  const navItems: DropdownNavItem[] = navigationData.map((item, index) => ({
    id: index,
    label: item.title,
    link: item.href,
    isActive: item.isActive,
    subMenus: navSubMenus[item.href],
  }));

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="relative mx-auto flex h-17 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <Logo />

        <DropdownNavigation navItems={navItems} className="hidden lg:block" />

        <div className="hidden lg:block">
          <AccountActions />
        </div>

        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="flex flex-col gap-6">
            <SheetHeader>
              <SheetTitle className="text-left">Menu</SheetTitle>
            </SheetHeader>
            <nav className="flex flex-col gap-1">
              {navigationData.map((item) => (
                <Link
                  key={item.title}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "rounded-full px-4 py-3 text-sm font-medium hover:bg-muted",
                    item.isActive && "bg-foreground text-background hover:bg-foreground",
                  )}
                >
                  {item.title}
                </Link>
              ))}
            </nav>
            <div className="mt-auto border-t border-border pt-4">
              <AccountActions stacked />
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  );
}
