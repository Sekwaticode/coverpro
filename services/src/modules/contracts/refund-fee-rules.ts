/**
 * The maths of TradeSafe's refund fee, kept free of imports so it can be tested alone.
 *
 * TradeSafe takes a fee from CoverPro's wallet for every refund. Sandbox, Dec 2026:
 *   - paid by EFT or wallet: a flat R7.50 + VAT, whatever the amount
 *   - paid by card: the same as the escrow's own processing fee (R299 on R10 000)
 * Other methods haven't been seen yet, so people are only ever asked for the flat fee.
 */
export const FLAT_REFUND_FEE = 8.63;

/** At most this share of a new booking goes towards a pro's unpaid refund fees. */
export const MAX_RECOVERY_SHARE = 0.2;

/** Smaller leftovers (from rounding to TradeSafe's percentages) aren't worth collecting. */
const MIN_OUTSTANDING_CENTS = 100;

const CARD_METHODS: ReadonlySet<string> = new Set(["CARD", "ECEN", "DINERS"]);

const toCents = (value: number) => Math.round(value * 100);

export const refundFeeOf = (transaction: {
  deposits?: { method: string | null; processed: boolean | null }[] | null;
  calculation: { processingFeeTotal: number | null } | null;
}) => {
  const paid = (transaction.deposits ?? []).filter((deposit) => deposit.processed);
  if (!paid.length) return 0;
  const byCard = paid.some((deposit) => CARD_METHODS.has(deposit.method ?? ""));
  return byCard
    ? Math.max(Number(transaction.calculation?.processingFeeTotal ?? 0), FLAT_REFUND_FEE)
    : FLAT_REFUND_FEE;
};

/**
 * What a new booking repays of `outstanding`. TradeSafe takes CoverPro's share as a
 * percentage, so this is rounded down to a whole number of basis points of the price.
 */
export const recoveryFor = (price: number, outstanding: number) => {
  const priceCents = toCents(price);
  const owed = toCents(outstanding);
  if (priceCents <= 0 || owed < MIN_OUTSTANDING_CENTS) return 0;
  const wanted = Math.min(owed, Math.floor(priceCents * MAX_RECOVERY_SHARE));
  const basisPoints = Math.floor((wanted * 10_000) / priceCents);
  return Math.floor((priceCents * basisPoints) / 10_000) / 100;
};

/** CoverPro's share of an escrow in percent, including a recovery from `recoveryFor`. */
export const agentFeePercent = (platformRate: number, price: number, recovery: number) =>
  Math.round(platformRate * 10_000 + (recovery > 0 ? (recovery * 10_000) / price : 0)) / 100;
