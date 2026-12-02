/**
 * The last step of signing in or up: registers the account with the API if needed and
 * sends the person to their dashboard. The session token goes in a header, never in a
 * URL, where it would end up in history and server logs.
 */

const HANDOFFS_KEY = "coverpro:handoffs";
// Being sent back here again and again means the dashboard can't see the session.
const LOOP_MS = 60_000;
const MAX_HANDOFFS = 2;

const goToError = (reason: string) => {
  window.location.assign(`/error?reason=${encodeURIComponent(reason)}`);
};

const recentHandoffs = (): number[] => {
  try {
    const times = JSON.parse(sessionStorage.getItem(HANDOFFS_KEY) ?? "[]") as number[];
    return times.filter((time) => Date.now() - time < LOOP_MS);
  } catch {
    return [];
  }
};

const rememberHandoffs = (times: number[]) => {
  try {
    sessionStorage.setItem(HANDOFFS_KEY, JSON.stringify(times));
  } catch {
    // Private mode: only the loop check is lost.
  }
};

type Options = {
  role: unknown;
  getToken: () => Promise<string | null>;
  /** Clerk's `buildUrlWithAuth`: carries a development session to another address. */
  buildUrlWithAuth: (url: string) => string;
  /** Not something the person just did: they were already signed in when the page opened. */
  automatic?: boolean;
};

let running: Promise<void> | null = null;

if (typeof window !== "undefined") {
  // The Back button can restore a page with its memory intact, including a finished hand-off.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) running = null;
  });
}

/** Safe to call twice: signing in and noticing the new session both lead here. */
export function finishSignIn(options: Options): Promise<void> {
  // Cleared again shortly after, for someone who comes back with the Back button.
  running ??= run(options).finally(() => {
    setTimeout(() => {
      running = null;
    }, 5_000);
  });
  return running;
}

async function run(options: Options): Promise<void> {
  if (typeof options.role !== "string") return goToError("account_not_registered");
  const handoffs = options.automatic ? recentHandoffs() : [];
  if (handoffs.length >= MAX_HANDOFFS) {
    rememberHandoffs([]);
    return goToError("session_not_shared");
  }

  try {
    const token = await options.getToken();
    if (!token) return goToError("invalid_or_expired_token");

    const response = await fetch("/api/sign-up", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role: options.role }),
    });
    const result = (await response.json().catch(() => null)) as {
      url?: string;
      reason?: string;
    } | null;
    if (!response.ok || !result?.url) return goToError(result?.reason ?? "service_unavailable");

    rememberHandoffs([...handoffs, Date.now()]);
    // Replaces this page, so Back from the dashboard doesn't return to the sign-in form.
    window.location.replace(options.buildUrlWithAuth(result.url));
  } catch {
    goToError("service_unavailable");
  }
}
