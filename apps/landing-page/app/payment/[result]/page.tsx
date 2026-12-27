/**
 * Where TradeSafe sends a client after its checkout: /payment/success or /payment/failure,
 * as set in the TradeSafe app's settings. Anyone can open these addresses, so nothing here
 * marks a booking as paid: only TradeSafe's callback to the API does that.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BrandMark } from "../../_components/landing-page/brand-mark";

export const metadata: Metadata = {
  title: "Your payment | CoverPro",
  robots: { index: false },
};

const FAILED_RESULTS = ["failure", "failed", "cancel", "cancelled", "canceled", "error"];

interface PaymentPageProps {
  params: Promise<{ result: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function PaymentPage({ params, searchParams }: PaymentPageProps) {
  const { result } = await params;
  const { reason, reference } = await searchParams;
  if (result !== "success" && !FAILED_RESULTS.includes(result)) notFound();

  const failed =
    result !== "success" || (typeof reason === "string" && /fail|cancel|declin|error/i.test(reason));
  // Only shown if it looks like a TradeSafe reference, so a link can't put other words here.
  const shownReference =
    typeof reference === "string" && /^[A-Z0-9]{4,16}$/i.test(reference) ? reference : null;
  const dashboard = process.env.NEXT_PUBLIC_CLIENT_DASHBOARD ?? "";

  return (
    <div className="flex min-h-svh flex-col bg-background font-sans">
      <header className="px-5 py-7 sm:px-8 sm:py-8">
        <Link href="/" className="inline-flex items-center gap-2.5" aria-label="CoverPro home">
          <BrandMark />
          <span className="font-display text-[22px] font-bold tracking-[-0.03em]">
            Cover<span className="text-[#e8552a]">Pro</span>
          </span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <section className="w-full max-w-md rounded-3xl border border-black/10 bg-white p-8 text-center">
          <span
            aria-hidden="true"
            className={`mx-auto grid size-12 place-items-center rounded-full text-xl font-bold ${
              failed ? "bg-[#fff0ee] text-[#a04f47]" : "bg-[#e9f6ee] text-[#23744a]"
            }`}
          >
            {failed ? "!" : "✓"}
          </span>
          <h1 className="mt-6 font-display text-3xl font-bold tracking-tight text-[#1b1522]">
            {failed ? "Your payment didn’t go through" : "Thanks, you’re done at TradeSafe"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#6f6975]">
            {failed
              ? "The payment was cancelled or declined, so your booking is still unpaid. You can try again from your bookings. If money did leave your account, don’t pay again: contact us first."
              : "We’re confirming your payment with TradeSafe. It usually takes a few seconds, and can take up to 15 minutes. Your contract opens from your bookings once it’s confirmed."}
          </p>
          {shownReference && (
            <p className="mt-5 rounded-xl border border-black/10 px-4 py-3 text-sm text-[#6f6975]">
              TradeSafe reference{" "}
              <span className="font-semibold text-[#1b1522]">{shownReference}</span>
            </p>
          )}
          <a
            href={`${dashboard}/bookings${failed ? "?payment=failed" : ""}`}
            className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#1b1522] text-sm font-semibold text-white! transition hover:bg-[#362e40]"
          >
            {failed ? "Back to my bookings" : "Go to my bookings"}
          </a>
          <a
            href="mailto:hello@coverpro.co.za"
            className="mt-4 inline-block text-sm font-semibold text-[#cf4a1c] hover:underline"
          >
            Need help? Email us
          </a>
        </section>
      </main>
    </div>
  );
}
