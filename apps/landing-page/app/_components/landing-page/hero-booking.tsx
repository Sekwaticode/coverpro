"use client";

import { motion, useReducedMotion } from "framer-motion";
import {
  BadgeCheck,
  Banknote,
  Check,
  CircleCheck,
  LockKeyhole,
  type LucideIcon,
  MousePointer2,
  Send,
  Tag as TagIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const stages: { label: string; icon: LucideIcon; note: string }[] = [
  { label: "Booked", icon: Send, note: "Request accepted, waiting for payment" },
  { label: "In escrow", icon: LockKeyhole, note: "R12,000 held by TradeSafe, work can start" },
  { label: "Approved", icon: CircleCheck, note: "Client approved the final milestone" },
  { label: "Paid", icon: Banknote, note: "Payment released to the pro" },
];

const facts = [
  ["Starts", "18 Jan"],
  ["Delivery", "21 days"],
  ["Milestones", "3"],
];

const milestones = [
  ["Logo design, 3 rounds", "R5,000"],
  ["Brand guidelines, 24 pages", "R4,500"],
  ["Launch assets", "R2,500"],
];

const STAGE_MS = 3200;

function Chip({
  icon: Icon,
  title,
  text,
  tint,
  className,
  delay = 0,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  tint: string;
  className: string;
  delay?: number;
}) {
  const still = useReducedMotion();

  return (
    <motion.div
      animate={still ? undefined : { y: [0, -7, 0] }}
      transition={{ duration: 5, delay, repeat: Infinity, ease: "easeInOut" }}
      className={cn(
        "absolute z-10 hidden items-center gap-2.5 rounded-2xl border border-border bg-card p-2.5 pr-4 shadow-xl shadow-foreground/8 sm:flex",
        className,
      )}
    >
      <span className={cn("flex size-9 items-center justify-center rounded-[10px]", tint)}>
        <Icon className="size-4.5" strokeWidth={1.75} />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{text}</span>
      </span>
    </motion.div>
  );
}

/** A made-up booking moving from request to payout. Decoration, so hidden from screen readers. */
export function HeroBooking() {
  const still = useReducedMotion();
  const [current, setCurrent] = useState(1);

  useEffect(() => {
    if (still) return;
    const timer = setInterval(() => setCurrent((stage) => (stage + 1) % stages.length), STAGE_MS);
    return () => clearInterval(timer);
  }, [still]);

  const stage = stages[current];
  const NoteIcon = stage.icon;

  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-full max-w-[35rem] [perspective:1500px] select-none sm:px-9 sm:pt-18 sm:pb-32"
    >
      <div className="absolute top-2 left-0 z-10 hidden sm:block">
        <MousePointer2 className="size-5 fill-card" strokeWidth={1.75} />
        <span className="ml-4 block rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background">
          Client is reviewing
        </span>
      </div>
      <Chip
        icon={BadgeCheck}
        title="Identity verified"
        text="Before they can list"
        tint="bg-accent text-accent-foreground"
        className="top-0 right-0"
      />
      <Chip
        icon={Banknote}
        title="R5,000 released"
        text="Milestone 1 approved"
        tint="bg-[#daf1e4] text-[#1f7a4c]"
        className="bottom-9 left-0"
        delay={0.8}
      />
      <Chip
        icon={TagIcon}
        title="Fixed price"
        text="Agreed upfront"
        tint="bg-[#e9e3f8] text-[#6246a8]"
        className="right-0 bottom-4"
        delay={1.6}
      />

      <div className="absolute bottom-2 left-1/2 hidden size-24 -translate-x-1/2 -rotate-12 items-center justify-center rounded-full bg-linear-to-br from-[var(--seal-from,#ff7a4d)] to-[var(--seal-to,#dc431a)] text-white/90 shadow-[6px_5px_0_var(--seal-edge,#b23511),0_24px_40px_-12px_var(--seal-glow,rgb(178_53_17/0.5))] sm:flex">
        <span className="flex size-18 items-center justify-center rounded-full shadow-[inset_0_2px_5px_var(--seal-inset,rgb(140_35_5/0.45))]">
          <Check className="size-10" strokeWidth={3} />
        </span>
      </div>

      <div className="rounded-3xl border border-border bg-card p-4 shadow-2xl shadow-foreground/15 sm:[transform:rotateY(-13deg)_rotateX(5deg)] sm:p-5">
        <div className="grid grid-cols-4 rounded-full bg-muted p-1">
          {stages.map(({ label, icon: Icon }, index) => (
            <span
              key={label}
              className={cn(
                "relative flex h-9 items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors duration-300",
                index === current ? "text-background" : "text-muted-foreground",
              )}
            >
              {index === current ? (
                <motion.span
                  layoutId="hero-stage"
                  className="absolute inset-0 rounded-full bg-foreground"
                  transition={{ type: "spring", bounce: 0.15, duration: 0.6 }}
                />
              ) : null}
              <Icon className="relative hidden size-3.5 min-[420px]:block" strokeWidth={1.75} />
              <span className="relative">{label}</span>
            </span>
          ))}
        </div>

        <div className="px-1.5 pt-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs text-muted-foreground">EXAMPLE BOOKING</p>
              <p className="mt-1 text-lg font-bold tracking-tight">Brand refresh</p>
              <p className="text-sm text-muted-foreground">For a coffee shop in Cape Town</p>
            </div>
            <span className="flex items-center gap-2 rounded-full bg-accent px-3 py-1.5 text-xs font-bold whitespace-nowrap text-accent-foreground">
              <span className="size-1.5 rounded-full bg-current" />
              {stage.label}
            </span>
          </div>

          <div className="mt-5 flex gap-7 border-y border-border py-3.5">
            {facts.map(([label, value]) => (
              <div key={label}>
                <p className="font-mono text-[10px] text-muted-foreground uppercase">{label}</p>
                <p className="mt-1 text-sm font-bold">{value}</p>
              </div>
            ))}
          </div>

          <div className="space-y-3 py-5 text-sm font-medium">
            {milestones.map(([name, price]) => (
              <p key={name} className="flex justify-between gap-4">
                {name}
                <span className="font-mono">{price}</span>
              </p>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-dashed border-foreground/20 pt-4">
            <span className="font-mono text-xs text-muted-foreground">TOTAL</span>
            <span className="text-4xl font-bold tracking-[-0.05em] sm:text-[2.75rem]">R12,000</span>
          </div>

          <p className="mt-4 flex items-center gap-3 rounded-2xl bg-muted px-4 py-3.5 text-sm font-medium">
            <NoteIcon className="size-4.5 shrink-0" strokeWidth={1.75} />
            {stage.note}
          </p>
        </div>
      </div>
    </div>
  );
}
