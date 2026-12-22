import Link from "next/link";

import { cn } from "@/lib/utils";

import { BrandMark } from "./brand-mark";

export function Footer({ className }: { className?: string }) {
  const footerLinkClass = "transition hover:text-foreground";

  return (
    <footer className={cn("border-t border-border bg-background", className)}>
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Link href="/" className="flex items-center gap-2.5">
              <BrandMark />
              <span className="font-display text-[22px] font-bold tracking-[-0.03em]">
                Cover<span className="text-primary">Pro</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-6 text-muted-foreground">
              South Africa&apos;s escrow-backed marketplace for freelancers,
              creatives and service pros of every kind.
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
              For clients
            </p>
            <div className="mt-4 flex flex-col gap-3 text-sm text-foreground/80">
              <Link href="/talents" className={footerLinkClass}>
                Browse services
              </Link>
              <Link href="/agencies" className={footerLinkClass}>
                Agencies &amp; teams
              </Link>
              <Link href="/#how-it-works" className={footerLinkClass}>
                How escrow works
              </Link>
            </div>
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
              For pros
            </p>
            <div className="mt-4 flex flex-col gap-3 text-sm text-foreground/80">
              <Link href="/signup?role=freelancer" className={footerLinkClass}>
                Join CoverPro
              </Link>
              <Link href="/#pricing" className={footerLinkClass}>
                Pricing
              </Link>
            </div>
          </div>
          <div>
            <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">
              Company
            </p>
            <div className="mt-4 flex flex-col gap-3 text-sm text-foreground/80">
              <Link href="/#top" className={footerLinkClass}>
                About
              </Link>
              <a href="mailto:hello@coverpro.co.za" className={footerLinkClass}>
                Contact
              </a>
            </div>
          </div>
        </div>
        <div className="mt-12 flex flex-col gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 CoverPro (Pty) Ltd. All rights reserved.</p>
          <div className="flex gap-5">
            <Link href="/privacy" className={footerLinkClass}>
              Privacy
            </Link>
            <Link href="/terms" className={footerLinkClass}>
              Terms
            </Link>
            <Link href="/accessibility" className={footerLinkClass}>
              Accessibility
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
