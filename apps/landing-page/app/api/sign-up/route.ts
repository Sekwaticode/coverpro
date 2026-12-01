import { createClerkClient, verifyToken } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";

const roles = ["client", "freelancer"] as const;

type SignupRole = (typeof roles)[number];

const isSignupRole = (value: unknown): value is SignupRole =>
  roles.some((role) => role === value);

const fail = (status: number, reason: string) => NextResponse.json({ reason }, { status });

/** POST { role }, with the Clerk session token as a bearer token -> { url } or { reason } */
export async function POST(request: NextRequest) {
  const authorization = request.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
  const role = body?.role;
  const secretKey = process.env.CLERK_SECRET_KEY;

  if (!token) return fail(401, "missing_signup_details");
  if (!isSignupRole(role)) return fail(400, "invalid_role");
  if (!secretKey) {
    console.error("CLERK_SECRET_KEY is not configured.");
    return fail(503, "authentication_unavailable");
  }

  try {
    const claims = await verifyToken(token, { secretKey });
    const user = await createClerkClient({ secretKey }).users.getUser(claims.sub);
    if (user.unsafeMetadata.role !== role) return fail(409, "role_mismatch");
  } catch (error) {
    console.error("Clerk sign-in verification failed.", error);
    return fail(401, "invalid_or_expired_token");
  }

  const dashboard =
    role === "client"
      ? process.env.NEXT_PUBLIC_CLIENT_DASHBOARD
      : process.env.NEXT_PUBLIC_FREELANCER_DASHBOARD;
  if (!dashboard) {
    console.error(`The ${role} dashboard URL is not configured.`);
    return fail(503, "service_unavailable");
  }

  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/auth/sign-up`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
      cache: "no-store",
    });
    if (!response.ok) {
      console.error(`Backend sign-up failed with status ${response.status}.`);
      return fail(
        response.status,
        response.status === 403
          ? "account_suspended"
          : response.status === 409
            ? "role_conflict"
            : "backend_signup_failed",
      );
    }
    const result = await response.json();
    const isOnboarded = result?.data?.isOnboarded === true;
    return NextResponse.json({
      url: new URL(isOnboarded ? "/" : "/profile/edit", dashboard).toString(),
    });
  } catch (error) {
    console.error("Backend sign-up request failed.", error);
    return fail(502, "service_unavailable");
  }
}
