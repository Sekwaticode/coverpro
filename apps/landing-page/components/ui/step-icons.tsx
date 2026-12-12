"use client";

/*
 * Icons for the "How it works" cards, MIT licensed except where noted:
 * - List, Search: line-md by Vjacheslav Trushkin
 * - Chat bubble: Heroicons Animated by Aniket Pawar
 * - Wallet: AnimateIcons by Avijit Dey
 * - Briefcase: Lucide Animated by dmytro
 * - Lock: Tabler Icons by Paweł Kuna
 * - User group: Hugeicons
 * - Check: from 21st.dev, source library and licence not confirmed
 *
 * The animated ones have a "normal" and an "animate" variant and no trigger of
 * their own: they follow the nearest motion parent (see StepCard).
 */
import { motion, type SVGMotionProps, type Variants } from "framer-motion";

type IconProps = SVGMotionProps<SVGSVGElement>;

function Icon(props: IconProps) {
  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    />
  );
}

/**
 * Draws a path between `start` and `end` seconds of a `total`-second animation.
 * It stays hidden until `start`, which a plain delay would not do.
 */
function draw(start: number, end: number, total: number): Variants {
  const from = start / total;
  const to = end / total;
  return {
    normal: { pathLength: 1, opacity: 1 },
    animate: {
      pathLength: [0, 0, 1, 1],
      opacity: [0, 0, 1, 1],
      transition: {
        duration: total,
        ease: "easeInOut",
        pathLength: { duration: total, times: [0, from, to, 1] },
        opacity: { duration: total, times: [0, from, Math.min(from + 0.01, to), 1] },
      },
    },
  };
}

const LIST_ROWS = [5, 10, 15, 20].map((y, row) => ({
  y,
  dot: draw(row * 0.3, row * 0.3 + 0.2, 1.2),
  line: draw(row * 0.3 + 0.1, row * 0.3 + 0.3, 1.2),
}));

export function ListIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {LIST_ROWS.map(({ y, dot, line }) => (
        <g key={y}>
          <motion.path d={`M4 ${y}h0.01`} variants={dot} />
          <motion.path d={`M8 ${y}h12`} variants={line} />
        </g>
      ))}
    </Icon>
  );
}

const SEARCH_LENS = draw(0, 0.5, 0.7);
const SEARCH_HANDLE = draw(0.5, 0.7, 0.7);

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <motion.path
        d="M10.76 13.24c-2.34 -2.34 -2.34 -6.14 0 -8.49c2.34 -2.34 6.14 -2.34 8.49 0c2.34 2.34 2.34 6.14 0 8.49c-2.34 2.34 -6.14 2.34 -8.49 0Z"
        variants={SEARCH_LENS}
      />
      <motion.path d="M10.5 13.5l-7.5 7.5" variants={SEARCH_HANDLE} />
    </Icon>
  );
}

const CHECK = draw(0, 0.5, 0.5);

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <motion.path
        d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.0588 8.83333 19 7"
        variants={CHECK}
      />
    </Icon>
  );
}

const CHAT_DOTS = [8.625, 12.75, 16.875].map((x, index) => {
  const step = index * 0.1;
  return {
    x,
    variants: {
      normal: { opacity: 1 },
      animate: {
        opacity: [1, 0, 0, 1, 1, 0, 0, 1],
        transition: {
          duration: 1.5,
          times: [0, 0.1, 0.1 + step, 0.2 + step, 0.5, 0.6, 0.6 + step, 0.7 + step],
        },
      },
    } satisfies Variants,
  };
});

export function ChatBubbleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      {CHAT_DOTS.map(({ x, variants }) => (
        <motion.path
          key={x}
          d={`M${x} 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0`}
          variants={variants}
        />
      ))}
      <path d="M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z" />
    </Icon>
  );
}

const WALLET_BODY: Variants = {
  normal: { pathLength: 1, opacity: 1 },
  animate: {
    pathLength: [0, 1],
    opacity: [0.4, 1],
    transition: { duration: 0.8, ease: "easeInOut" },
  },
};
const WALLET_FLAP: Variants = {
  normal: { rotate: 0 },
  animate: {
    rotate: [0, -6, 0, -3, 0],
    transition: { duration: 1.1, ease: "easeInOut" },
  },
};
const WALLET_CLASP: Variants = {
  normal: { x: 0, opacity: 1 },
  animate: {
    x: [0, 0, 6, 0],
    opacity: [0, 0, 1, 1],
    transition: { duration: 1.25, ease: "easeInOut", times: [0, 0.36, 0.68, 1] },
  },
};

export function WalletIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <motion.path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" variants={WALLET_BODY} />
      <motion.path
        d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"
        style={{ originX: 0.1, originY: 0.5 }}
        variants={WALLET_FLAP}
      />
      <motion.path d="M14 12h4" variants={WALLET_CLASP} />
    </Icon>
  );
}

const BRIEFCASE_SWAY: Variants = {
  normal: { rotate: 0 },
  animate: {
    rotate: [0, 4, -3, 2, 0],
    transition: { duration: 0.9, ease: "easeInOut", times: [0, 0.25, 0.5, 0.75, 1] },
  },
};

export function BriefcaseIcon({ style, ...props }: IconProps) {
  return (
    <Icon variants={BRIEFCASE_SWAY} style={{ originX: 0.5, originY: 0.17, ...style }} {...props}>
      <path d="M12 12h.01" />
      <path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
      <path d="M22 13a18.15 18.15 0 0 1-20 0" />
      <rect height="14" rx="2" width="20" x="2" y="6" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
      <path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0-2 0m-3-5V7a4 4 0 1 1 8 0v4" />
    </Icon>
  );
}

export function UserGroupIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8.5 3.708A2.5 2.5 0 0 0 6 8m-2.625 8.5C2.615 16.5 2 15.859 2 15.068c0-1.61 1.667-3.219 4.5-3.528m9-7.832A2.5 2.5 0 0 1 18 8m2.625 8.5c.76 0 1.375-.642 1.375-1.433c0-1.609-1.666-3.218-4.5-3.527" />
      <circle cx="12" cy="8.5" r="3" />
      <path d="M12 14.5c-3.75 0-6 2.143-6 4.286c0 .947.672 1.714 1.5 1.714h9c.828 0 1.5-.767 1.5-1.714c0-2.143-2.25-4.286-6-4.286" />
    </Icon>
  );
}
