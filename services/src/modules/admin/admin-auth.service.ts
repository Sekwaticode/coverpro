/**
 * Admin sign-in. Each admin has their own password (scrypt). A session is a signed token
 * naming the admin; the dashboard checks the signature, and this API also checks that the
 * admin still exists, isn't disabled and hasn't changed their password since.
 */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { desc, eq } from "drizzle-orm";
import { db } from "../../database/client.js";
import { admin_audit_log, admin_users } from "../../database/schema.js";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  length: number,
) => Promise<Buffer>;

const KEY_LENGTH = 64;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export type AdminIdentity = { id: string; email: string; name: string };

export const hashPassword = async (password: string) => {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
};

const passwordMatches = async (password: string, stored: string) => {
  const [salt, key] = stored.split(":");
  const expected = Buffer.from(key ?? "", "hex");
  const actual = await scryptAsync(password, Buffer.from(salt ?? "", "hex"), KEY_LENGTH);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

// Compared against when the email is unknown, so both cases take equally long.
const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(KEY_LENGTH * 2)}`;

export const verifyAdminPassword = async (
  email: string,
  password: string,
): Promise<AdminIdentity | null> => {
  const [admin] = await db.select().from(admin_users).where(eq(admin_users.email, email)).limit(1);
  const matches = await passwordMatches(password, admin?.password_hash ?? DUMMY_HASH);
  if (!admin || !matches || admin.disabled_at) return null;
  await db
    .update(admin_users)
    .set({ last_login_at: new Date() })
    .where(eq(admin_users.id, admin.id));
  return { id: admin.id, email: admin.email, name: admin.name };
};

const sign = (payload: string, secret: string) =>
  createHmac("sha256", secret).update(payload).digest("hex");

/** Format shared with apps/admin-dashboard/lib/admin-session.ts. */
export const createAdminSession = (admin: AdminIdentity, secret: string) => {
  const issuedAt = Date.now();
  const payload = Buffer.from(
    JSON.stringify({ sub: admin.id, iat: issuedAt, exp: issuedAt + SESSION_TTL_MS }),
  ).toString("base64url");
  return {
    token: `${payload}.${sign(payload, secret)}`,
    maxAgeSeconds: Math.floor(SESSION_TTL_MS / 1000),
  };
};

const readSession = (token: string, secret: string): { sub: string; iat: number } | null => {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
  try {
    const { sub, iat, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof sub !== "string" || typeof iat !== "number" || typeof exp !== "number") return null;
    return exp > Date.now() ? { sub, iat } : null;
  } catch {
    return null;
  }
};

export const verifyAdminSession = async (
  token: string | undefined,
  secret: string,
): Promise<AdminIdentity | null> => {
  const session = token ? readSession(token, secret) : null;
  if (!session) return null;
  const [admin] = await db
    .select()
    .from(admin_users)
    .where(eq(admin_users.id, session.sub))
    .limit(1);
  if (!admin || admin.disabled_at || admin.password_changed_at.getTime() > session.iat) return null;
  return { id: admin.id, email: admin.email, name: admin.name };
};

export const recordAdminAction = async (entry: {
  admin: { id: string | null; email: string };
  action: string;
  target?: string | null;
  ip?: string | null;
}) => {
  await db.insert(admin_audit_log).values({
    admin_id: entry.admin.id,
    admin_email: entry.admin.email.slice(0, 254),
    action: entry.action,
    target: entry.target?.slice(0, 500) ?? null,
    ip: entry.ip ?? null,
  });
};

export const getAuditLog = async (page: { limit: number; offset: number }) => {
  const rows = await db
    .select({
      id: admin_audit_log.id,
      adminEmail: admin_audit_log.admin_email,
      action: admin_audit_log.action,
      target: admin_audit_log.target,
      ip: admin_audit_log.ip,
      createdAt: admin_audit_log.created_at,
    })
    .from(admin_audit_log)
    .orderBy(desc(admin_audit_log.created_at))
    .limit(page.limit + 1)
    .offset(page.offset);
  return { results: rows.slice(0, page.limit), hasMore: rows.length > page.limit };
};
