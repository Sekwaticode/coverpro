// Admin sessions. The API signs a token naming the admin when they sign in (see
// services/src/modules/admin/admin-auth.service.ts); the cookie's mere presence proves
// nothing, so middleware recomputes the HMAC. The API checks every request again, and
// also that the admin hasn't been disabled.

export const SESSION_COOKIE = "admin_session";

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
}

function fromHex(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[0-9a-f]{64}$/.test(value)) return null;
  return Uint8Array.from(value.match(/../g)!, (byte) => parseInt(byte, 16));
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string,
): Promise<boolean> {
  const [payload, signatureHex] = token?.split(".") ?? [];
  const signature = signatureHex ? fromHex(signatureHex) : null;
  if (!payload || !signature) return false;

  // Constant-time comparison.
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret),
    signature,
    new TextEncoder().encode(payload),
  );
  if (!valid) return false;

  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof exp === "number" && exp > Date.now();
  } catch {
    return false;
  }
}
