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

/** TradeSafe's callback source IPs, from its callback docs (Nov 2026). */
export const TRADESAFE_CALLBACK_IPS = {
  sandbox: ["13.244.48.16", "13.244.147.116"],
  production: ["13.244.170.245", "13.244.43.204"],
} as const;

/** "::ffff:1.2.3.4" (IPv4 seen by an IPv6 socket) -> "1.2.3.4". */
const normalizeIp = (ip: string | undefined) => ip?.trim().replace(/^::ffff:/i, "") || undefined;

const LOOPBACK = new Set(["127.0.0.1", "::1"]);

export type CallbackRequest = {
  ip?: string;
  socket: { remoteAddress?: string };
  headers: Record<string, string | string[] | undefined>;
};

/**
 * The address a callback came from. Normally Express's request.ip, which is only right if
 * TRUST_PROXY_HOPS is. Behind the local cloudflared tunnel, CF-Connecting-IP is used, but
 * only when the connection itself comes from this machine (cloudflared): anyone else can
 * send that header.
 */
export const callbackClientIp = (
  request: CallbackRequest,
  behindTunnel: boolean,
): string | undefined => {
  if (behindTunnel && LOOPBACK.has(normalizeIp(request.socket.remoteAddress) ?? "")) {
    const header = request.headers["cf-connecting-ip"];
    const value = normalizeIp(Array.isArray(header) ? header[0] : header);
    if (value) return value;
  }
  return normalizeIp(request.ip);
};

export const isTradeSafeCallbackIp = (
  ip: string | undefined,
  environment: keyof typeof TRADESAFE_CALLBACK_IPS,
) => Boolean(ip) && (TRADESAFE_CALLBACK_IPS[environment] as readonly string[]).includes(ip!);

/** Top-level and `data` keys, for logging a body we couldn't read (no values). */
export const callbackBodyKeys = (body: unknown): string => {
  if (!isRecord(body)) return "";
  const keys = Object.keys(body);
  if (isRecord(body.data)) keys.push(...Object.keys(body.data).map((key) => `data.${key}`));
  return keys.join(",");
};
