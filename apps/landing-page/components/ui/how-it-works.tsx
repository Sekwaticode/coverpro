"use client";

import { motion, useAnimation, useReducedMotion } from "framer-motion";
import type { HTMLAttributes, ReactNode } from "react";

export interface HowItWorksStep {
  icon: ReactNode;
  title: string;
  description: string;
  benefits: string[];
}

/**
 * One step: icon, title, description and a short list of benefits.
 * The icon's animation plays when the card comes into view (scrolling to it or
 * opening its tab) and again on hover.
 */
function StepCard({ step, number }: { step: HowItWorksStep; number: number }) {
  const controls = useAnimation();
  const reducedMotion = useReducedMotion();
  const playIcon = () => {
    if (!reducedMotion) void controls.start("animate");
  };

  return (
    <motion.li
      initial="normal"
      animate={controls}
      onViewportEnter={playIcon}
      viewport={{ amount: 0.3 }}
      onMouseEnter={playIcon}
      className="relative rounded-2xl border border-border p-6 text-foreground transition-all duration-300 ease-in-out hover:border-primary/50 motion-safe:hover:scale-[1.02]"
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-primary">
          {step.icon}
        </div>
        {/* On phones the cards stack, so the number sits here instead of on the line above. */}
        <span
          aria-hidden="true"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground md:hidden"
        >
          {number}
        </span>
      </div>
      <h3 className="mb-2 text-xl font-semibold tracking-tight">{step.title}</h3>
      <p className="mb-6 text-base leading-7 text-muted-foreground">{step.description}</p>
      <ul className="space-y-3 text-sm leading-6">
        {step.benefits.map((benefit) => (
          <li key={benefit} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/20"
            >
              <span className="h-2 w-2 rounded-full bg-primary" />
            </span>
            <span className="text-muted-foreground">{benefit}</span>
          </li>
        ))}
      </ul>
    </motion.li>
  );
}

/** A three-step process: numbered line on top, one card per step below. */
export function HowItWorksSteps({
  steps,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { steps: [HowItWorksStep, HowItWorksStep, HowItWorksStep] }) {
  return (
    <div className={className} {...props}>
      <div aria-hidden="true" className="relative mb-8 hidden md:block">
        <div className="absolute top-1/2 left-[16.6667%] h-0.5 w-[66.6667%] -translate-y-1/2 bg-border" />
        <div className="relative grid grid-cols-3 gap-8">
          {steps.map((step, index) => (
            <div
              key={step.title}
              className="flex h-8 w-8 items-center justify-center justify-self-center rounded-full bg-muted text-sm font-semibold text-foreground ring-4 ring-background"
            >
              {index + 1}
            </div>
          ))}
        </div>
      </div>

      <ol className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-8">
        {steps.map((step, index) => (
          <StepCard key={step.title} step={step} number={index + 1} />
        ))}
      </ol>
    </div>
  );
}
