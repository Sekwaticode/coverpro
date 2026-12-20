const OFFLINE =
  "We couldn't connect. Please check your internet connection and try again.";

/** Text meant for developers: Clerk's own prefix, URLs, error codes and browser fetch failures. */
const TECHNICAL = /clerk|https?:\/\/|\(code=|typeerror|failed to fetch|load failed|networkerror/i;
const NETWORK = /network ?error|failed to fetch|load failed/i;

/**
 * Turns an auth error into something a person can act on. Clerk's API errors carry a
 * user-facing `longMessage`; everything technical becomes `fallback` or a connection hint.
 */
export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") return fallback;

  const { code, message, longMessage, errors } = error as {
    code?: unknown;
    message?: unknown;
    longMessage?: unknown;
    errors?: { message?: string; longMessage?: string }[];
  };

  if (code === "network_error" || NETWORK.test(String(message ?? ""))) return OFFLINE;

  const first = Array.isArray(errors) ? errors[0] : undefined;
  const readable = [first?.longMessage, first?.message, longMessage, message].find(
    (text): text is string =>
      typeof text === "string" && text.trim() !== "" && !TECHNICAL.test(text),
  );
  return readable ?? fallback;
}
