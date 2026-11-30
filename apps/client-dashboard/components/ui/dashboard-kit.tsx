"use client";

/** Shared pieces of the dashboard pages. Kept identical in all four dashboard apps. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import Link from "next/link";
import {
  MotionConfig,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type Variants,
} from "motion/react";
import { X, type LucideIcon } from "lucide-react";

export type StatFormat = "money" | "count";

export interface DashboardAction {
  label: string;
  href: string;
  icon: LucideIcon;
  primary?: boolean;
}

/* ----------------------------------------------------------------- helpers */

export const E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

/** Exact rand amount; cents only when there are any. */
export const formatRand = (value: number) =>
  `R${Number.isInteger(value) ? whole.format(value) : cents.format(value)}`;

export const formatStat = (value: number, format: StatFormat) => {
  if (format === "count") return whole.format(Math.round(value));
  return value >= 1_000_000 ? `R${compact.format(value)}` : `R${whole.format(value)}`;
};

// Fixed time zone so the server and browser render the same day.
const dayFormat = new Intl.DateTimeFormat("en-ZA", {
  day: "numeric",
  month: "short",
  timeZone: "Africa/Johannesburg",
});
const yearFormat = new Intl.DateTimeFormat("en-ZA", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Africa/Johannesburg",
});
/** Day and month, with the year when it isn't this year. */
export const formatDay = (value: string) => {
  const date = new Date(value);
  return (date.getUTCFullYear() === new Date().getUTCFullYear() ? dayFormat : yearFormat).format(date);
};

/* ------------------------------------------------------------------ styles */

const STYLE = `
.cpd{
  --cpd-accent:#dd5c1b;--cpd-accent-deep:#8a3610;--cpd-text:#b84a12;--cpd-soft:#faece4;
  --cpd-card:#fff;--cpd-fg:#272624;--cpd-muted:#76726e;--cpd-track:#f6ebe4;--cpd-border:#efe4dc;--cpd-hatch:#b9a79b;
  --cpd-shadow:0 1px 2px rgb(60 30 15/.04),0 10px 26px -14px rgb(60 30 15/.14);
  color:var(--cpd-fg);font-variant-numeric:tabular-nums;
}
.cpd-focus:focus-visible{outline:none;box-shadow:0 0 0 3px var(--cpd-card),0 0 0 5px var(--cpd-accent)}
.cpd-primary{color:#fff;background:linear-gradient(180deg,#d0551a,#a9410f)}
.cpd-primary:hover{background:linear-gradient(180deg,#c14d14,#93380d)}
.cpd-ghost{color:var(--cpd-fg);background:var(--cpd-card);box-shadow:inset 0 0 0 1.5px var(--cpd-accent-deep)}
.cpd-ghost:hover{background:var(--cpd-soft)}
.cpd-hero{color:#fff;background:linear-gradient(135deg,#c54f14 0%,#82320d 100%);box-shadow:0 16px 32px -18px rgb(130 50 13/.8)}
.cpd-hero::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(90% 80% at 100% 100%,rgb(240 166 124/.28),transparent 60%)}
.cpd-swirl{position:relative;isolation:isolate;overflow:hidden;color:#fdf3ed;background:#1d1411}
.cpd-swirl::before{content:"";position:absolute;inset:-40%;z-index:-1;background:
  repeating-radial-gradient(circle at 78% 70%,transparent 0 14px,rgb(231 120 64/.13) 15px 16px),
  radial-gradient(60% 55% at 88% 88%,rgb(160 62 15/.75),transparent 70%),
  radial-gradient(60% 50% at 10% 0%,#3a2015,transparent 70%)}
.cpd-hatch{background:repeating-linear-gradient(-45deg,var(--cpd-hatch) 0 2px,transparent 2px 5px);box-shadow:inset 0 0 0 1px rgb(185 167 155/.55)}
.cpd-hatch-dark{background:repeating-linear-gradient(-45deg,rgb(253 243 237/.55) 0 2px,transparent 2px 6px);box-shadow:inset 0 0 0 1px rgb(253 243 237/.35)}
@media (prefers-reduced-motion:reduce){.cpd *,.cpd *::before,.cpd *::after{transition-duration:.01ms!important;animation:none!important}}
`;

const pageV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};
export const cardV: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.75, ease: E_OUT } },
};

/* ------------------------------------------------------------------- atoms */

export function Card({
  children,
  className = "",
  label,
  lift,
}: {
  children: ReactNode;
  className?: string;
  label: string;
  lift?: boolean;
}) {
  return (
    <motion.section
      variants={cardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.4, ease: E_OUT } } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-[var(--cpd-card)] p-4 shadow-[var(--cpd-shadow)] sm:p-5 ${className}`}
    >
      {children}
    </motion.section>
  );
}

export function CardHead({ title, href }: { title: string; href?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[17px] font-medium tracking-[-0.02em]">{title}</h2>
      {href ? (
        <Link
          href={href}
          className="cpd-focus rounded-full px-1 text-[var(--cpd-text)] hover:underline"
        >
          <span className="text-xs font-semibold">View all</span>
          <span className="sr-only">: {title}</span>
        </Link>
      ) : null}
    </div>
  );
}

export function Empty({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center py-10 text-center">
      <div>
        <Icon aria-hidden="true" className="mx-auto h-7 w-7 text-[var(--cpd-hatch)]" strokeWidth={1.5} />
        <p className="mt-3 max-w-60 text-[13px] text-[var(--cpd-muted)]">{children}</p>
      </div>
    </div>
  );
}

export function CountUp({ value, format }: { value: number; format: StatFormat }) {
  const reduce = useReducedMotion();
  const current = useMotionValue(0);
  const text = useTransform(current, (latest) => formatStat(latest, format));
  useEffect(() => {
    if (reduce) {
      current.set(value);
      return;
    }
    const controls = animate(current, value, { duration: 1.2, delay: 0.25, ease: E_OUT });
    return () => controls.stop();
  }, [current, reduce, value]);
  return (
    <>
      <span className="sr-only">{formatStat(value, format)}</span>
      <motion.span aria-hidden="true">{text}</motion.span>
    </>
  );
}

/** Pulled a little toward the pointer. */
function MagneticLink({ action }: { action: DashboardAction }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });
  const Icon = action.icon;
  return (
    <motion.span
      style={{ x, y }}
      className="inline-flex"
      onPointerMove={(event) => {
        if (reduce || event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        mx.set((event.clientX - box.left - box.width / 2) * 0.22);
        my.set((event.clientY - box.top - box.height / 2) * 0.28);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      <Link
        href={action.href}
        className={`cpd-focus inline-flex h-11 w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ${action.primary ? "cpd-primary" : "cpd-ghost"}`}
      >
        <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
        {action.label}
      </Link>
    </motion.span>
  );
}

function RiseTitle({ text }: { text: string }) {
  return (
    <h1 className="text-3xl leading-[1.12] font-semibold tracking-[-0.04em] sm:text-4xl">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.split(" ").map((word, index) => (
          <span key={index}>
            {index ? " " : null}
            <span className="-mb-[0.12em] inline-block overflow-hidden pb-[0.12em] align-top">
              <motion.span
                className="inline-block"
                initial={{ y: "115%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.8, ease: E_P4, delay: 0.05 + index * 0.07 }}
              >
                {word}
              </motion.span>
            </span>
          </span>
        ))}
      </span>
    </h1>
  );
}

/** Page wrapper: colours, motion settings and the title row. */
export function DashboardSurface({
  title,
  subtitle,
  actions,
  controls,
  children,
}: {
  title: string;
  subtitle: string;
  actions?: DashboardAction[];
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <style>{STYLE}</style>
      <motion.div className="cpd min-w-0" variants={pageV} initial="hidden" animate="show">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <RiseTitle text={title} />
            <p className="mt-2 text-sm text-[var(--cpd-muted)]">{subtitle}</p>
          </div>
          {actions?.length || controls ? (
            <div className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">
              {controls}
              {actions?.map((action) => (
                <MagneticLink key={action.href} action={action} />
              ))}
            </div>
          ) : null}
        </header>
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export function PillButton({
  children,
  onClick,
  primary,
  type = "button",
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`cpd-focus inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 whitespace-nowrap transition-colors duration-200 disabled:cursor-default disabled:opacity-60 ${primary ? "cpd-primary" : "cpd-ghost"}`}
    >
      <span className="inline-flex items-center gap-2 text-sm font-semibold">{children}</span>
    </button>
  );
}

/** Segmented control with a sliding pill. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-[var(--cpd-card)] p-1 shadow-[var(--cpd-shadow)]"
    >
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.id)}
            className={`cpd-focus relative h-9 flex-none cursor-pointer rounded-full px-4 whitespace-nowrap transition-colors ${on ? "text-white" : "text-[var(--cpd-muted)] hover:text-[var(--cpd-fg)]"}`}
          >
            {on ? (
              <motion.span
                layoutId={id}
                className="cpd-primary absolute inset-0 rounded-full"
                transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              />
            ) : null}
            <span className="relative text-[13px] font-medium">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const TINTS = ["#f6cdb8", "#f3dfbf", "#e9d3c8", "#f8d9d0", "#ead9b8", "#f1c3a7"];

export function PersonAvatar({
  name,
  src,
  size = 40,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]!.toUpperCase()).join("");
  const tint = TINTS[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TINTS.length];
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} style={{ width: size, height: size }} className="flex-none rounded-full object-cover" />
  ) : (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, background: tint, fontSize: Math.round(size * 0.34) }}
      className="grid flex-none place-items-center rounded-full font-semibold text-[#5c2a10]"
    >
      {initials || "?"}
    </span>
  );
}

/** Native modal: the browser handles focus, Escape and the backdrop. */
export function Modal({
  title,
  onClose,
  side,
  children,
}: {
  title: string;
  onClose: () => void;
  /** Slide-over on the right instead of a centred box. */
  side?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className={`bg-[var(--cpd-card)] p-0 text-[var(--cpd-fg)] shadow-2xl backdrop:bg-[#2a1a12]/45 backdrop:backdrop-blur-[2px] ${
        side
          ? "mt-0 mr-0 mb-0 ml-auto h-dvh max-h-none w-full max-w-[400px] sm:rounded-l-[22px]"
          : "m-auto w-[calc(100%-2rem)] max-w-[440px] rounded-[22px]"
      }`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={id} className="text-xl font-semibold tracking-[-0.03em]">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={() => ref.current?.close()}
            className="cpd-focus grid h-9 w-9 flex-none cursor-pointer place-items-center rounded-full text-[var(--cpd-muted)] hover:bg-[var(--cpd-track)]"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard" aria-busy="true" className="animate-pulse">
      <div className="h-10 w-64 rounded-full bg-[#f0dcd1]" />
      <div className="mt-3 h-4 w-80 max-w-full rounded-full bg-[#f4e6de]" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="h-[138px] rounded-[20px] bg-white" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <div className="h-72 rounded-[20px] bg-white" />
        <div className="h-72 rounded-[20px] bg-white" />
      </div>
    </div>
  );
}

export function DashboardError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-[20px] border border-[#ead7d5] bg-[#fff8f7] px-6 py-10 text-center">
      <p className="text-sm text-[#9a5953]">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 h-10 cursor-pointer rounded-full bg-[#272624] px-5 text-sm font-semibold text-white"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
