import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../lib/admin-session";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const password = typeof body?.password === "string" ? body.password : "";

  const backendResponse = await fetch(
    `${process.env.NEXT_PUBLIC_SERVER_URI}/admin/auth/login`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    },
  ).catch(() => null);

  if (!backendResponse) {
    return NextResponse.json(
      { success: false, message: "Could not reach the server." },
      { status: 502 },
    );
  }

  const result = await backendResponse.json().catch(() => null);
  if (!backendResponse.ok || typeof result?.data?.token !== "string") {
    return NextResponse.json(
      { success: false, message: result?.message ?? "Sign-in failed." },
      { status: backendResponse.ok ? 502 : backendResponse.status },
    );
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, result.data.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: result.data.maxAgeSeconds,
    path: "/",
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
