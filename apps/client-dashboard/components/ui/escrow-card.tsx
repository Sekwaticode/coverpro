"use client";

import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type EscrowCardProps = {
  /** Amount in rand that will be paid into escrow. */
  amount: number;
  /** Who the funds are held for (freelancer / agency name). */
  payee: string;
  /** Short label for what is being funded, e.g. "Milestone 1". */
  label: string;
  /** Optional detail, e.g. the milestone title. */
  description?: string;
  /** Gradient accent rings, as in the credit-card design. */
  ring1?: string;
  ring2?: string;
  className?: string;
};

/**
 * Display-only payment card in the credit-card style.
 *
 * It never collects card details: payment happens on TradeSafe's hosted
 * checkout, which keeps card data out of CoverPro entirely.
 */
export function EscrowCard({
  amount,
  payee,
  label,
  description,
  ring1 = "#ff6be7",
  ring2 = "#7288ff",
  className,
}: EscrowCardProps) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setRevealed(false);
    const frame = requestAnimationFrame(() => setRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, [amount]);

  const characters = `R${amount.toLocaleString("en-ZA")}`.split("");

  return (
    <section
      aria-label={`${label}: R${amount.toLocaleString("en-ZA")} held in escrow for ${payee}`}
      className={cn(
        "relative isolate mx-auto h-52 w-full max-w-[420px] overflow-hidden rounded-[20px] bg-gradient-to-br from-[#323941] to-[#061018] px-6 pt-5 pb-6 text-white shadow-[0_33px_50px_-15px_rgba(50,55,63,0.66)] sm:h-[233px] sm:px-[30px] sm:pt-6 sm:pb-[30px]",
        className,
      )}
    >
      {/* Blurred accent rings */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-[45px] -left-[17%] -z-10 size-[300px] rounded-full border-[16px] blur-[13px]"
        style={{ borderColor: ring1 }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[55%] -left-[200px] -z-10 size-[300px] rounded-full border-[16px] blur-[13px]"
        style={{ borderColor: ring2 }}
      />

      <div className="flex h-full flex-col justify-between">
        <header className="flex items-center justify-between font-semibold">
          <span>CoverPro Escrow</span>
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm">
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Secured by TradeSafe
          </span>
        </header>

        {/* Amount with the slot-reveal animation from the card-number field */}
        <div
          aria-hidden="true"
          className="flex h-[33px] overflow-hidden text-[26px] leading-[33px] tracking-wide"
        >
          {characters.map((character, index) => (
            <span
              className={cn(
                "flex flex-col transition-transform duration-300 ease-out motion-reduce:transition-none",
                revealed ? "-translate-y-[33px]" : "translate-y-0",
              )}
              key={`${index}-${character}`}
              style={{ transitionDelay: `${index * 45}ms` }}
            >
              <span className="block h-[33px] opacity-40">#</span>
              <span className="block h-[33px]">{character}</span>
            </span>
          ))}
        </div>

        <footer className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase opacity-80">
              Held for
            </p>
            <p className="truncate uppercase">{payee}</p>
          </div>
          <div className="min-w-0 max-w-[45%] text-right">
            <p className="text-xs font-semibold uppercase opacity-80">
              {label}
            </p>
            <p className="flex items-center justify-end gap-1 truncate text-sm">
              <Lock aria-hidden="true" className="size-3 shrink-0" />
              <span className="truncate">{description ?? "Escrow"}</span>
            </p>
          </div>
        </footer>
      </div>
    </section>
  );
}
