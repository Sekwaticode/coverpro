/**
 * Parsing of TradeSafe callback requests. Kept free of database and Redis imports so it
 * can be tested on its own.
 */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

/**
 * The transaction id from a callback body. TradeSafe's docs wrap the transaction in
 * `data`: { url, data: { id, reference, state, balance, allocations, ... } }.
 * The top-level `id` / `transactionId` forms are kept as fallbacks.
 */
export const callbackTransactionId = (body: unknown): string | undefined => {
  if (!isRecord(body)) return undefined;
  const data = isRecord(body.data) ? body.data : undefined;
  return (
    nonEmptyString(data?.id) ?? nonEmptyString(body.id) ?? nonEmptyString(body.transactionId)
  );
};

/** Top-level and `data` keys, for logging a body we couldn't read (no values). */
export const callbackBodyKeys = (body: unknown): string => {
  if (!isRecord(body)) return "";
  const keys = Object.keys(body);
  if (isRecord(body.data)) keys.push(...Object.keys(body.data).map((key) => `data.${key}`));
  return keys.join(",");
};
