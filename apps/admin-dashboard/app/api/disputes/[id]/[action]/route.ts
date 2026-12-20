import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "../../../../../lib/admin-session";

// What the dashboard may call, by method. The backend checks the session again.
const ALLOWED: Record<string, string[]> = {
  GET: ["messages"],
  POST: ["entries", "resolve", "refund-fee", "refund-fee-waiver"],
};

async function forward(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  const { id, action } = await params;
  if (!ALLOWED[request.method]?.includes(action)) {
    return NextResponse.json({ success: false, message: "Not found." }, { status: 404 });
  }
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/admin/disputes/${encodeURIComponent(id)}/${action}${request.nextUrl.search}`,
      {
        method: request.method,
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: request.method === "POST" ? await request.text() : undefined,
      },
    );
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json(
      { success: false, message: "Could not reach the server." },
      { status: 502 },
    );
  }
}

export const GET = forward;
export const POST = forward;
