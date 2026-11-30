"use client";

// Shared with apps/freelancer-dashboard/components/ui/payout-card.tsx (keep in sync).
import { BadgeCheck, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

export type PayoutCardField = "holder" | "bank" | "account" | "id" | null;

type PayoutCardProps = {
  holder: string;
  bankName?: string;
  accountType?: string;
  /** Raw digits while typing, or an already-masked value from the server. */
  accountNumber: string;
  idLabel?: string;
  /** Raw ID while typing, or an already-masked value from the server. */
  idNumber?: string;
  /** Field currently focused in the form; highlights it and flips for "id". */
  focus?: PayoutCardField;
  verified?: boolean;
  ring1?: string;
  ring2?: string;
  className?: string;
};

const SLOT_COUNT = 11; // most SA bank account numbers are 9–11 digits

function maskMiddle(value: string) {
  // Keep the first 2 and last 3 characters readable, like a card number mask.
  return value
    .split("")
    .map((character, index) =>
      /\d/.test(character) && index >= 2 && index < value.length - 3
        ? "*"
        : character,
    );
}

function maskId(value: string) {
  if (!value) return "";
  if (value.includes("*")) return value;
  return value.length <= 3
    ? value
    : `${"*".repeat(value.length - 3)}${value.slice(-3)}`;
}

function Rings({ ring1, ring2 }: { ring1: string; ring2: string }) {
  return (
    <>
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
    </>
  );
}

const face =
  "absolute inset-0 isolate overflow-hidden rounded-[20px] bg-gradient-to-br from-[#323941] to-[#061018] text-white shadow-[0_33px_50px_-15px_rgba(50,55,63,0.66)] backface-hidden";

const highlight = (active: boolean) =>
  cn(
    "-mx-2 rounded-xl px-2 py-1 transition-shadow duration-300",
    active && "shadow-[0_0_0_1px_#fff,0_0_5px_#fff]",
  );

/** Live preview of the payout bank account, in the credit-card style. */
export function PayoutCard({
  holder,
  bankName,
  accountType,
  accountNumber,
  idLabel = "SA ID",
  idNumber = "",
  focus = null,
  verified = false,
  ring1 = "#ff6be7",
  ring2 = "#7288ff",
  className,
}: PayoutCardProps) {
  const characters = maskMiddle(accountNumber.replace(/\s+/g, "").slice(0, 16));
  const slots = Math.max(SLOT_COUNT, characters.length);
  const flipped = focus === "id";

  return (
    <div
      className={cn(
        "relative mx-auto h-52 w-full max-w-[420px] perspective-[1000px] sm:h-[233px]",
        className,
      )}
    >
      <div
        className={cn(
          "relative h-full w-full transition-transform duration-700 transform-3d motion-reduce:transition-none",
          flipped && "rotate-y-180",
        )}
      >
        {/* FRONT */}
        <section
          aria-label="Payout account preview"
          className={cn(face, "flex flex-col justify-between px-6 pt-5 pb-6 sm:px-[30px] sm:pt-6 sm:pb-[30px]")}
        >
          <Rings ring1={ring1} ring2={ring2} />
          <header className="flex items-center justify-between gap-3 font-semibold">
            <span className={cn(highlight(focus === "bank"), "flex min-w-0 items-center gap-2")}>
              <Landmark aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">{bankName || "Your bank"}</span>
            </span>
            {verified ? (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm">
                <BadgeCheck aria-hidden="true" className="size-3.5" />
                Verified
              </span>
            ) : (
              <span className="shrink-0 text-xs font-medium opacity-80">
                Payout account
              </span>
            )}
          </header>

          <div
            aria-label="Account number"
            className={cn(
              highlight(focus === "account"),
              "flex h-[41px] overflow-hidden text-[22px] leading-[33px]",
            )}
          >
            {Array.from({ length: slots }, (_, index) => {
              const character = characters[index];
              const filled = character !== undefined;
              return (
                <span
                  className={cn(
                    "flex flex-col transition-transform duration-200 motion-reduce:transition-none",
                    filled ? "-translate-y-[33px]" : "translate-y-0",
                    index > 0 && index % 4 === 0 && "ml-2.5",
                  )}
                  key={index}
                >
                  <span className="block h-[33px] opacity-60">#</span>
                  <span className="block h-[33px]">{character ?? "#"}</span>
                </span>
              );
            })}
          </div>

          <footer className="flex items-end justify-between gap-4">
            <div className={cn(highlight(focus === "holder"), "min-w-0")}>
              <p className="text-xs font-semibold uppercase opacity-80">
                Account holder
              </p>
              <p className="truncate uppercase">
                {holder.trim() || "Name on account"}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs font-semibold uppercase opacity-80">Type</p>
              <p className="uppercase">{accountType || "—"}</p>
            </div>
          </footer>
        </section>

        {/* BACK */}
        <section
          aria-hidden={!flipped}
          className={cn(face, "rotate-y-180 pt-6")}
        >
          <Rings ring1={ring1} ring2={ring2} />
          <div className="h-10 w-full bg-[#6b7280]" />
          <div className="mt-6 flex flex-col items-end px-8 text-sm font-semibold uppercase">
            <span>{idLabel}</span>
            <div className="mt-1.5 flex h-11 w-full items-center justify-end rounded-xl bg-white px-3 text-xl tracking-widest text-black">
              {maskId(idNumber) || "•••"}
            </div>
            <p className="mt-3 text-[11px] font-medium normal-case opacity-80">
              Shared only with TradeSafe for verification
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
